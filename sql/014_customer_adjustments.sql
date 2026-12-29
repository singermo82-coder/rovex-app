-- =====================================================================
-- ROVEX · مؤثرات العملاء اليومية · migration 014
-- جدول سجل المؤثرات + دالة الحفظ v2
--
-- لا يلمس: كشف الحساب (customer_statement*) · محرك المتأخرات (overdue_report*)
--          · حساب 1120 · customer_effects_save_v1 (تفضل كما هي).
--
-- المسار المحاسبي/الحسابي للمؤثرات (نفس مسار المحرك، مش مسار موازي):
--   تحصيل  → collections عبر api.add_collection (قيد + توزيع على الفواتير)
--   نولون  → customer_invoices (فاتورة نولون) → يدخل في «مستحق» المحرك
--   كوبون/خصم/مرتجع → weekly_manual_control.pending_coupons للفترة → يخصم من
--                       رصيد العميل مرة واحدة في فترته (مش أسبوعياً زي stock
--                       coupon_weekly اللي بيتكرر خصمه في كل فترة تالية)
-- =====================================================================

begin;

-- ١) سجل المؤثرات
create table if not exists public.customer_adjustments (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null default api.current_tenant()
                    references public.tenants(id) on delete cascade,
  customer_id     uuid not null references public.customers(id) on delete cascade,
  adjustment_type text not null
                    check (adjustment_type in ('تحصيل','كوبون','خصم','نولون','مرتجع')),
  amount          numeric(14,2) not null check (amount > 0),
  adjustment_date date not null,
  note            text not null default '',
  ref_id          uuid,
  created_by      uuid default public.nizam_uid(),
  created_at      timestamptz not null default now()
);

create index if not exists customer_adjustments_day_idx
  on public.customer_adjustments (tenant_id, adjustment_date);
create index if not exists customer_adjustments_cust_idx
  on public.customer_adjustments (tenant_id, customer_id, adjustment_date);

alter table public.customer_adjustments enable row level security;
alter table public.customer_adjustments force row level security;

drop policy if exists tenant_isolation on public.customer_adjustments;
create policy tenant_isolation on public.customer_adjustments
  for all
  using (tenant_id = api.current_tenant())
  with check (tenant_id = api.current_tenant());

grant select, insert, update on public.customer_adjustments to authenticated;

-- ٢) دالة الحفظ — نسخة جديدة جنب القديمة
create or replace function api.customer_effects_save_v2(
  p_date date, p_bank uuid, p_rows jsonb, p_actor uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public','api'
as $function$
declare
  v_tenant uuid; r jsonb; cid uuid;
  v_coll numeric; v_coup numeric; v_disc numeric; v_ret numeric; v_frt numeric; v_notes text;
  v_red numeric; v_period date;
  v_acc_ar uuid; v_acc_other uuid; v_entry uuid; v_no integer; v_line integer;
  n_coll int := 0; n_red int := 0; n_frt int := 0;
  v_tot_coll numeric := 0; v_tot_red numeric := 0; v_tot_frt numeric := 0;
  v_res jsonb; v_inv_no text; v_seq int := 0; v_coll_id uuid; v_inv_id uuid;
  v_saved jsonb := '[]'::jsonb;
begin
  if p_date is null then
    return jsonb_build_object('ok', false, 'error', 'التاريخ مطلوب');
  end if;
  if coalesce(p_actor, public.nizam_uid()) is null then
    return jsonb_build_object('ok', false, 'error', 'المستخدم مطلوب');
  end if;

  perform set_config('request.jwt.claims',
                     json_build_object('sub', coalesce(p_actor, public.nizam_uid()), 'role', 'authenticated')::text, true);
  p_actor := coalesce(p_actor, public.nizam_uid());
  v_tenant := api.current_tenant();
  if v_tenant is null then
    return jsonb_build_object('ok', false, 'error', 'مفيش تينانت');
  end if;

  select id into v_acc_ar    from chart_of_accounts where tenant_id = v_tenant and code = '1120';
  select id into v_acc_other from chart_of_accounts where tenant_id = v_tenant and code = '4200';
  if v_acc_ar is null or v_acc_other is null then
    return jsonb_build_object('ok', false, 'error', 'حساب 1120 أو 4200 مش موجود في دليل الحسابات');
  end if;

  if api.my_role() not in ('owner','accountant') then
    return jsonb_build_object('ok', false, 'error', 'دورك للعرض فقط');
  end if;

  v_period := api.period_start(p_date);

  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    cid := nullif(r->>'customer_id','')::uuid;
    continue when cid is null;
    continue when not exists (select 1 from customers where id = cid and tenant_id = v_tenant);

    v_coll := greatest(coalesce(nullif(r->>'collection','')::numeric, 0), 0);
    v_coup := greatest(coalesce(nullif(r->>'coupon','')::numeric, 0), 0);
    v_disc := greatest(coalesce(nullif(r->>'discount','')::numeric, 0), 0);
    v_ret  := greatest(coalesce(nullif(r->>'return_amount','')::numeric, 0), 0);
    v_frt  := greatest(coalesce(nullif(r->>'freight','')::numeric, 0), 0);
    v_notes := coalesce(r->>'notes','');
    v_red := v_coup + v_disc + v_ret;

    -- ١) تحصيل: نفس مسار التحصيل المعتمد (قيد + توزيع على الفواتير)
    if v_coll > 0 then
      v_res := api.add_collection(p_date, cid, v_coll, p_bank, '', v_notes);
      if not coalesce((v_res->>'ok')::boolean, false) then
        return jsonb_build_object('ok', false,
                                  'error', 'تحصيل فشل: ' || coalesce(v_res->>'error',''),
                                  'customer_id', cid);
      end if;
      v_coll_id := nullif(v_res->>'id','')::uuid;
      insert into customer_adjustments(tenant_id, customer_id, adjustment_type, amount,
                                       adjustment_date, note, ref_id, created_by)
      values (v_tenant, cid, 'تحصيل', v_coll, p_date, v_notes, v_coll_id, p_actor);
      n_coll := n_coll + 1; v_tot_coll := v_tot_coll + v_coll;
      v_saved := v_saved || jsonb_build_object('customer_id', cid, 'type', 'تحصيل',
                                               'amount', round(v_coll,2), 'ref', v_coll_id);
    end if;

    -- ٢) كوبون / خصم / مرتجع: تخفيض على رصيد العميل في فترته
    if v_red > 0 then
      insert into weekly_manual_control(tenant_id, period_start, customer_id, pending_coupons,
                                        notes, updated_at, updated_by)
      values (v_tenant, v_period, cid, v_red, v_notes, now(), p_actor)
      on conflict (tenant_id, period_start, customer_id) do update
        set pending_coupons = coalesce(weekly_manual_control.pending_coupons, 0) + excluded.pending_coupons,
            notes = nullif(btrim(coalesce(weekly_manual_control.notes,'') || ' ' || excluded.notes), ''),
            updated_at = now(),
            updated_by = p_actor;

      if v_coup > 0 then
        insert into customer_adjustments(tenant_id, customer_id, adjustment_type, amount,
                                         adjustment_date, note, created_by)
        values (v_tenant, cid, 'كوبون', v_coup, p_date, v_notes, p_actor);
        v_saved := v_saved || jsonb_build_object('customer_id', cid, 'type', 'كوبون', 'amount', round(v_coup,2));
      end if;
      if v_disc > 0 then
        insert into customer_adjustments(tenant_id, customer_id, adjustment_type, amount,
                                         adjustment_date, note, created_by)
        values (v_tenant, cid, 'خصم', v_disc, p_date, v_notes, p_actor);
        v_saved := v_saved || jsonb_build_object('customer_id', cid, 'type', 'خصم', 'amount', round(v_disc,2));
      end if;
      if v_ret > 0 then
        insert into customer_adjustments(tenant_id, customer_id, adjustment_type, amount,
                                         adjustment_date, note, created_by)
        values (v_tenant, cid, 'مرتجع', v_ret, p_date, v_notes, p_actor);
        v_saved := v_saved || jsonb_build_object('customer_id', cid, 'type', 'مرتجع', 'amount', round(v_ret,2));
      end if;

      n_red := n_red + 1; v_tot_red := v_tot_red + v_red;
    end if;

    -- ٣) نولون: فاتورة على العميل تدخل في «مستحق» المحرك
    if v_frt > 0 then
      v_seq := 0;
      loop
        v_seq := v_seq + 1;
        v_inv_no := 'نولون-' || to_char(p_date,'YYYYMMDD') || '-' || v_seq;
        exit when not exists (select 1 from customer_invoices
                               where tenant_id = v_tenant and customer_id = cid
                                 and invoice_no = v_inv_no);
        if v_seq > 500 then
          return jsonb_build_object('ok', false, 'error', 'تعذّر ترقيم فاتورة النولون', 'customer_id', cid);
        end if;
      end loop;

      insert into customer_invoices(tenant_id, customer_id, invoice_no, invoice_date, due_date,
                                    amount, settled_amount, status, currency, original_amount,
                                    egp_rate, notes)
      values (v_tenant, cid, v_inv_no, p_date, p_date, v_frt, 0, 'مفتوحة', 'EGP', v_frt, 1,
              nullif(btrim('نولون ' || v_notes), ''))
      returning id into v_inv_id;

      insert into customer_adjustments(tenant_id, customer_id, adjustment_type, amount,
                                       adjustment_date, note, ref_id, created_by)
      values (v_tenant, cid, 'نولون', v_frt, p_date, v_notes, v_inv_id, p_actor);

      -- العميل اللي عليه «مستحق يدوي» في الأسبوع: المحرك بيستخدم الرقم اليدوي بدل
      -- مجموع الفواتير، فالنولون لازم يزيد الرقم اليدوي كمان، وإلا الفاتورة تظهر
      -- في الكشف من غير ما الرصيد يتحرك.
      update weekly_overdue_manual_due
         set manual_due = coalesce(manual_due, 0) + v_frt,
             updated_at = now(),
             updated_by = p_actor
       where tenant_id = v_tenant and period_start = v_period and customer_id = cid;

      n_frt := n_frt + 1; v_tot_frt := v_tot_frt + v_frt;
      v_saved := v_saved || jsonb_build_object('customer_id', cid, 'type', 'نولون',
                                               'amount', round(v_frt,2), 'ref', v_inv_id);
    end if;
  end loop;

  -- ٤) قيد واحد للحركات غير النقدية (نولون + تخفيضات)
  if v_tot_red > 0 or v_tot_frt > 0 then
    perform pg_advisory_xact_lock(hashtext('journal_entries.legacy:' || v_tenant::text));
    v_no := coalesce((select max(legacy_id) from journal_entries where tenant_id = v_tenant), 0) + 1;
    insert into journal_entries(tenant_id, legacy_id, entry_date, description, reference, source_type,
                                source_id, status, is_automatic, currency, exchange_rate)
    values (v_tenant, v_no, p_date, 'مؤثرات العملاء اليومية', 'مؤثرات', 'customer_effects',
            gen_random_uuid(), 'posted', false, 'EGP', 1)
    returning id into v_entry;

    v_line := 0;
    if v_tot_frt > 0 then
      v_line := v_line + 1;
      insert into journal_entry_lines(tenant_id, entry_id, line_no, account_id, debit, credit,
                                      currency, foreign_amount, exchange_rate, notes, rate_source)
      values (v_tenant, v_entry, v_line, v_acc_ar, v_tot_frt, 0, 'EGP', v_tot_frt, 1,
              'نولون على العملاء', 'movement');
      v_line := v_line + 1;
      insert into journal_entry_lines(tenant_id, entry_id, line_no, account_id, debit, credit,
                                      currency, foreign_amount, exchange_rate, notes, rate_source)
      values (v_tenant, v_entry, v_line, v_acc_other, 0, v_tot_frt, 'EGP', v_tot_frt, 1,
              'نولون', 'movement');
    end if;
    if v_tot_red > 0 then
      v_line := v_line + 1;
      insert into journal_entry_lines(tenant_id, entry_id, line_no, account_id, debit, credit,
                                      currency, foreign_amount, exchange_rate, notes, rate_source)
      values (v_tenant, v_entry, v_line, v_acc_other, v_tot_red, 0, 'EGP', v_tot_red, 1,
              'كوبونات وخصومات ومرتجعات', 'movement');
      v_line := v_line + 1;
      insert into journal_entry_lines(tenant_id, entry_id, line_no, account_id, debit, credit,
                                      currency, foreign_amount, exchange_rate, notes, rate_source)
      values (v_tenant, v_entry, v_line, v_acc_ar, 0, v_tot_red, 'EGP', v_tot_red, 1,
              'كوبونات وخصومات ومرتجعات', 'movement');
    end if;
  end if;

  return jsonb_build_object(
    'ok', true, 'date', p_date, 'period', v_period,
    'collections', n_coll, 'collections_total', round(v_tot_coll,2),
    'reductions', n_red,   'reductions_total', round(v_tot_red,2),
    'freight', n_frt,      'freight_total', round(v_tot_frt,2),
    'journal_entry', v_entry,
    'saved', v_saved);
end $function$;

grant execute on function api.customer_effects_save_v2(date, uuid, jsonb, uuid) to authenticated;

-- ٣) قراءة شاشة المؤثرات ليوم واحد
create or replace function api.customer_effects_day(p_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public','api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_day date := coalesce(p_date, current_date);
begin
  if public.nizam_uid() is null then
    raise exception 'not authenticated' using errcode='42501',
      detail = jsonb_build_object('code','auth.not_authenticated','values','{}'::jsonb)::text;
  end if;
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.'
      using detail = jsonb_build_object('code','tenant.no_context','values','{}'::jsonb)::text;
  end if;

  return (
    with adj as (
      select a.customer_id,
             coalesce(sum(a.amount) filter (where a.adjustment_type = 'تحصيل'), 0) as collection,
             coalesce(sum(a.amount) filter (where a.adjustment_type = 'كوبون'), 0) as coupon,
             coalesce(sum(a.amount) filter (where a.adjustment_type = 'خصم'),   0) as discount,
             coalesce(sum(a.amount) filter (where a.adjustment_type = 'نولون'), 0) as freight,
             coalesce(sum(a.amount) filter (where a.adjustment_type = 'مرتجع'), 0) as return_amount,
             string_agg(distinct nullif(btrim(a.note), ''), ' · ') as notes,
             count(*) as n
        from customer_adjustments a
       where a.tenant_id = v_tenant and a.adjustment_date = v_day
       group by 1),
    od as (
      select (r->>'customer_id')::uuid as cid, (r->>'remaining')::numeric as rem
        from jsonb_array_elements(coalesce(api.overdue_report(v_day) -> 'rows', '[]'::jsonb)) r),
    cust as (
      select c.id, c.name
        from customers c
       where c.tenant_id = v_tenant
         and (api.rep_scope() is null or btrim(coalesce(c.representative,'')) = api.rep_scope()))
    select jsonb_build_object(
      'date', v_day,
      'banks', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name,
                                                            'currency', coalesce(b.currency,'EGP'))
                                          order by b.name)
                           from bank_accounts b where b.tenant_id = v_tenant and b.active), '[]'::jsonb),
      'saved', coalesce((select jsonb_agg(jsonb_build_object('customer_id', a.customer_id,
                                                             'customer_name', c.name,
                                                             'type', a.adjustment_type,
                                                             'amount', a.amount,
                                                             'note', a.note,
                                                             'at', a.created_at)
                                           order by a.created_at desc, a.adjustment_type)
                          from customer_adjustments a join customers c on c.id = a.customer_id
                         where a.tenant_id = v_tenant and a.adjustment_date = v_day), '[]'::jsonb),
      'rows', coalesce(jsonb_agg(jsonb_build_object(
                'customer_id', c.id, 'name', c.name,
                'collection', coalesce(adj.collection, 0),
                'coupon', coalesce(adj.coupon, 0),
                'discount', coalesce(adj.discount, 0),
                'freight', coalesce(adj.freight, 0),
                'return_amount', coalesce(adj.return_amount, 0),
                'notes', coalesce(adj.notes, ''),
                'saved', coalesce(adj.n, 0) > 0,
                'overdue', coalesce(od.rem, 0))
              order by c.name), '[]'::jsonb))
      from cust c
      left join adj on adj.customer_id = c.id
      left join od  on od.cid = c.id);
end $function$;

grant execute on function api.customer_effects_day(date) to authenticated;

commit;
