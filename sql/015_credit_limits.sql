-- =====================================================================
-- ROVEX · حدود الائتمان الشهرية · migration 015
--
-- القاعدة اللي حدّدها محمد (٢٩/١٢):
--   الحد الائتماني بيتقاس على **إجمالي مسحوباته من البضاعة في الشهر الميلادي**
--   — مش على المتأخرات ومش على إجمالي اللي عليه.
--   مثال: عميل حده ٥ مليون، سحب ٤.٥ مليون → إشعار تحذيري.
--          وصل ٥ مليون → تتوقف أي طلبية/فاتورة جديدة عليه في الشهر ده.
--          أول الشهر الجديد الحد يتفتح ٥ مليون من تاني.
--          المدير المالي (محمد) يقدر يعدّي الحد بموافقة مسجّلة باسمه.
--
-- لا يلمس: كشف الحساب · محرك المتأخرات · حساب 1120 · invoice_save القديم
--          (invoice_save بيتعاد بناه هنا بنفس التوقيع + بارامتر تجاوز اختياري).
--
-- المسار: customer_invoices هي مسحوبات البضاعة. فواتير النولون مستثناة
--         (رقمها بيبدأ بـ«نولون-» وهي مصاريف نقل مش بضاعة)، والمرتجعات
--         بتخصم من المسحوب.
-- =====================================================================

begin;

-- ١) إعدادات الحد الشهري لكل تينانت
create table if not exists public.credit_limit_settings (
  tenant_id      uuid primary key references public.tenants(id) on delete cascade,
  warn_pct       numeric(5,2) not null default 90 check (warn_pct > 0 and warn_pct <= 100),
  block_enabled  boolean not null default true,
  notify_enabled boolean not null default true,
  updated_at     timestamptz not null default now(),
  updated_by     uuid
);

alter table public.credit_limit_settings enable row level security;
alter table public.credit_limit_settings force row level security;
drop policy if exists tenant_isolation on public.credit_limit_settings;
create policy tenant_isolation on public.credit_limit_settings
  for all using (tenant_id = api.current_tenant())
  with check (tenant_id = api.current_tenant());
grant select, insert, update on public.credit_limit_settings to authenticated;

-- ٢) تجاوزات معتمدة من المدير المالي (موافقة مسجّلة باسمه)
create table if not exists public.credit_limit_overrides (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default api.current_tenant()
                 references public.tenants(id) on delete cascade,
  customer_id  uuid not null references public.customers(id) on delete cascade,
  month_start  date not null,
  extra_amount numeric(14,2) not null check (extra_amount > 0),
  reason       text not null,
  approved_by  uuid not null default public.nizam_uid(),
  approved_role text,
  created_at   timestamptz not null default now()
);

create index if not exists credit_limit_overrides_lookup_idx
  on public.credit_limit_overrides (tenant_id, customer_id, month_start);

alter table public.credit_limit_overrides enable row level security;
alter table public.credit_limit_overrides force row level security;
drop policy if exists tenant_isolation on public.credit_limit_overrides;
create policy tenant_isolation on public.credit_limit_overrides
  for all using (tenant_id = api.current_tenant())
  with check (tenant_id = api.current_tenant());
grant select on public.credit_limit_overrides to authenticated;

-- ٣) سجل الإشعارات — يمنع تكرار نفس التنبيه لنفس العميل في نفس الشهر
create table if not exists public.credit_limit_alert_log (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  customer_id  uuid not null references public.customers(id) on delete cascade,
  month_start  date not null,
  level        text not null check (level in ('warn','reached')),
  drawn        numeric(14,2) not null default 0,
  limit_amount numeric(14,2) not null default 0,
  sent_at      timestamptz not null default now(),
  unique (tenant_id, customer_id, month_start, level)
);

alter table public.credit_limit_alert_log enable row level security;
alter table public.credit_limit_alert_log force row level security;
drop policy if exists tenant_isolation on public.credit_limit_alert_log;
create policy tenant_isolation on public.credit_limit_alert_log
  for all using (tenant_id = api.current_tenant())
  with check (tenant_id = api.current_tenant());
grant select on public.credit_limit_alert_log to authenticated;

-- ٤) أول الشهر الميلادي
create or replace function public.credit_month_start(p_date date default null)
returns date
language sql
immutable
as $function$
  select (date_trunc('month', coalesce(p_date, current_date)))::date
$function$;

-- ٥) المسحوب من البضاعة في شهر: فواتير العملاء − المرتجعات
create or replace function public.credit_drawn(
  p_tenant uuid, p_customer uuid, p_month date, p_exclude_invoice uuid default null)
returns numeric
language sql
stable
security definer
set search_path to 'public'
as $function$
  with m as (select public.credit_month_start(p_month) as m0)
  select coalesce((
           select sum(coalesce(i.amount, 0))
             from public.customer_invoices i, m
            where i.tenant_id = p_tenant
              and i.customer_id = p_customer
              and i.invoice_date >= m.m0
              and i.invoice_date <  (m.m0 + interval '1 month')
              and coalesce(i.status, '') not in ('ملغاة', 'ملغى', 'محذوفة', 'cancelled', 'void')
              and coalesce(i.invoice_no, '') not like 'نولون-%'
              and (p_exclude_invoice is null or i.id <> p_exclude_invoice)
         ), 0)
       - coalesce((
           select sum(coalesce(a.amount, 0))
             from public.customer_adjustments a, m
            where a.tenant_id = p_tenant
              and a.customer_id = p_customer
              and a.adjustment_type = 'مرتجع'
              and a.adjustment_date >= m.m0
              and a.adjustment_date <  (m.m0 + interval '1 month')
         ), 0)
$function$;

-- ٦) التجاوز المعتمد للعميل في شهر
create or replace function public.credit_override_total(
  p_tenant uuid, p_customer uuid, p_month date)
returns numeric
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(sum(o.extra_amount), 0)
    from public.credit_limit_overrides o
   where o.tenant_id = p_tenant
     and o.customer_id = p_customer
     and o.month_start = public.credit_month_start(p_month)
$function$;

-- ٧) إعدادات التينانت (مع القيم الافتراضية)
create or replace function public.credit_settings(p_tenant uuid)
returns table (warn_pct numeric, block_enabled boolean, notify_enabled boolean)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(s.warn_pct, 90), coalesce(s.block_enabled, true), coalesce(s.notify_enabled, true)
    from (select 1) x
    left join public.credit_limit_settings s on s.tenant_id = p_tenant
$function$;

commit;

-- =====================================================================
-- ٨) تقرير حدود الائتمان — كل عميل: الحد · المسحوب · النسبة · المتاح · الحالة
-- =====================================================================
create or replace function api.credit_limits_report(p_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_month  date := public.credit_month_start(p_month);
  v_warn   numeric; v_block boolean; v_notify boolean;
  v_rows   jsonb; v_count int; v_reached int; v_near int;
  v_lim numeric; v_drawn numeric; v_extra numeric; v_unlimited int;
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  select warn_pct, block_enabled, notify_enabled into v_warn, v_block, v_notify
    from public.credit_settings(v_tenant);

  with base as (
    select c.id, c.name, c.representative, c.credit_limit,
           public.credit_drawn(v_tenant, c.id, v_month) as drawn,
           public.credit_override_total(v_tenant, c.id, v_month) as extra
      from public.customers c
     where c.tenant_id = v_tenant and coalesce(c.credit_limit, 0) > 0
  ), calc as (
    select b.id, b.name, b.representative, b.credit_limit, b.extra,
           (b.credit_limit + b.extra) as cap,
           round(b.drawn, 2) as drawn,
           round(b.credit_limit + b.extra - b.drawn, 2) as available,
           case when (b.credit_limit + b.extra) > 0
                then round(b.drawn * 100.0 / (b.credit_limit + b.extra), 2) else 0 end as pct
      from base b
  ), tagged as (
    select c.*,
           case when c.drawn >= c.cap - 0.005 then 'reached'
                when c.pct >= v_warn then 'warn'
                when c.drawn > 0 then 'ok'
                else 'empty' end as status
      from calc c
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'customer_id', t.id, 'name', t.name, 'representative', t.representative,
           'credit_limit', t.credit_limit, 'extra_approved', t.extra, 'cap', t.cap,
           'drawn', t.drawn, 'available', t.available, 'pct', t.pct,
           'status', t.status, 'blocked', (t.status = 'reached')
         ) order by t.pct desc nulls last, t.drawn desc, t.name), '[]'::jsonb),
         count(*),
         count(*) filter (where t.status = 'reached'),
         count(*) filter (where t.status = 'warn'),
         coalesce(sum(t.credit_limit), 0),
         coalesce(sum(t.drawn), 0),
         coalesce(sum(t.extra), 0)
    into v_rows, v_count, v_reached, v_near, v_lim, v_drawn, v_extra
    from tagged t;

  select count(*) into v_unlimited from public.customers
   where tenant_id = v_tenant and coalesce(credit_limit, 0) <= 0;

  return jsonb_build_object(
    'month', v_month,
    'month_label', to_char(v_month, 'MM/YYYY'),
    'warn_pct', v_warn, 'block_enabled', v_block, 'notify_enabled', v_notify,
    'count', v_count, 'reached_count', v_reached, 'near_count', v_near,
    'unlimited_count', v_unlimited,
    'totals', jsonb_build_object(
        'limit', round(v_lim, 2), 'drawn', round(v_drawn, 2), 'extra', round(v_extra, 2),
        'available', round(v_lim + v_extra - v_drawn, 2),
        'pct', case when (v_lim + v_extra) > 0 then round(v_drawn * 100.0 / (v_lim + v_extra), 2) else 0 end),
    'rows', v_rows);
end $function$;

grant execute on function api.credit_limits_report(date) to authenticated;

-- =====================================================================
-- ٩) حالة الحد لعميل واحد — تستخدمها شاشة الفاتورة قبل الحفظ
-- =====================================================================
create or replace function api.credit_limit_status(p_customer uuid, p_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_month  date := public.credit_month_start(p_month);
  v_warn numeric; v_block boolean; v_notify boolean;
  c record; v_drawn numeric; v_extra numeric; v_cap numeric; v_pct numeric; v_status text;
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  select * into c from public.customers where id = p_customer and tenant_id = v_tenant;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'العميل غير موجود.');
  end if;
  select warn_pct, block_enabled, notify_enabled into v_warn, v_block, v_notify
    from public.credit_settings(v_tenant);
  v_drawn := public.credit_drawn(v_tenant, p_customer, v_month);
  v_extra := public.credit_override_total(v_tenant, p_customer, v_month);
  v_cap   := coalesce(c.credit_limit, 0) + v_extra;
  v_pct   := case when v_cap > 0 then round(v_drawn * 100.0 / v_cap, 2) else 0 end;
  v_status := case when coalesce(c.credit_limit, 0) <= 0 then 'unlimited'
                   when v_drawn >= v_cap - 0.005 then 'reached'
                   when v_pct >= v_warn then 'warn'
                   when v_drawn > 0 then 'ok'
                   else 'empty' end;
  return jsonb_build_object(
    'ok', true, 'customer_id', p_customer, 'name', c.name,
    'month', v_month, 'month_label', to_char(v_month, 'MM/YYYY'),
    'credit_limit', coalesce(c.credit_limit, 0), 'extra_approved', v_extra, 'cap', v_cap,
    'drawn', round(v_drawn, 2), 'available', round(v_cap - v_drawn, 2), 'pct', v_pct,
    'status', v_status,
    'blocked', (v_status = 'reached' and v_block),
    'warn_pct', v_warn, 'block_enabled', v_block, 'notify_enabled', v_notify);
end $function$;

grant execute on function api.credit_limit_status(uuid, date) to authenticated;

-- =====================================================================
-- ١٠) تجاوز الحد بموافقة المدير المالي — مسجّل باسمه
-- =====================================================================
create or replace function api.credit_override_create(
  p_customer uuid, p_extra numeric, p_reason text, p_month date default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_role text := api.my_role();
  v_month date := public.credit_month_start(p_month);
  v_id uuid;
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  if v_role not in ('owner', 'finance_manager') then
    return jsonb_build_object('ok', false, 'error', 'التجاوز بموافقة المدير المالي أو المالك فقط.');
  end if;
  if coalesce(p_extra, 0) <= 0 then
    return jsonb_build_object('ok', false, 'error', 'مبلغ التجاوز لازم يكون أكبر من صفر.');
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'سبب التجاوز مطلوب.');
  end if;
  if not exists (select 1 from public.customers where id = p_customer and tenant_id = v_tenant) then
    return jsonb_build_object('ok', false, 'error', 'العميل غير موجود.');
  end if;

  insert into public.credit_limit_overrides(tenant_id, customer_id, month_start, extra_amount, reason, approved_by, approved_role)
  values (v_tenant, p_customer, v_month, round(p_extra, 2), btrim(p_reason), public.nizam_uid(), v_role)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'month', v_month, 'extra', round(p_extra, 2));
end $function$;

grant execute on function api.credit_override_create(uuid, numeric, text, date) to authenticated;

-- =====================================================================
-- ١١) إعدادات العتبة — المالك فقط
-- =====================================================================
create or replace function api.credit_settings_set(
  p_warn_pct numeric default null,
  p_block_enabled boolean default null,
  p_notify_enabled boolean default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_role text := api.my_role();
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  if v_role <> 'owner' then
    return jsonb_build_object('ok', false, 'error', 'الإعدادات للمالك فقط.');
  end if;
  if p_warn_pct is not null and (p_warn_pct <= 0 or p_warn_pct > 100) then
    return jsonb_build_object('ok', false, 'error', 'نسبة التحذير لازم تكون بين ١ و١٠٠.');
  end if;

  insert into public.credit_limit_settings(tenant_id, warn_pct, block_enabled, notify_enabled, updated_at, updated_by)
  values (v_tenant, coalesce(p_warn_pct, 90), coalesce(p_block_enabled, true), coalesce(p_notify_enabled, true), now(), public.nizam_uid())
  on conflict (tenant_id) do update
     set warn_pct = coalesce(p_warn_pct, public.credit_limit_settings.warn_pct),
         block_enabled = coalesce(p_block_enabled, public.credit_limit_settings.block_enabled),
         notify_enabled = coalesce(p_notify_enabled, public.credit_limit_settings.notify_enabled),
         updated_at = now(),
         updated_by = public.nizam_uid();

  return jsonb_build_object('ok', true) || (select jsonb_build_object('warn_pct', warn_pct, 'block_enabled', block_enabled, 'notify_enabled', notify_enabled)
                                              from public.credit_settings(v_tenant));
end $function$;

grant execute on function api.credit_settings_set(numeric, boolean, boolean) to authenticated;

-- =====================================================================
-- ١٢) invoice_save — نفس التوقيع بالحرف + حاجز حد السحب الشهري
--     الحاجز بيقف عند الحد بالظبط (مش ٩٠٪). التجاوز بمبلغ معتمد من
--     المدير المالي في credit_limit_overrides. فواتير النولون مستثناة.
-- =====================================================================
create or replace function api.invoice_save(p_id uuid, p_invoice_no text, p_invoice_date date, p_customer uuid, p_amount numeric, p_settled numeric DEFAULT 0, p_status text DEFAULT 'مفتوحة'::text, p_notes text DEFAULT ''::text, p_currency text DEFAULT 'EGP'::text, p_exclude boolean DEFAULT false, p_reason text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c record; cd int; d date; amt numeric; cur text := 'EGP'; orig numeric; rate numeric := 1; newid uuid;
        v_tenant uuid; v_limit numeric; v_drawn numeric; v_extra numeric; v_cap numeric;
        v_block boolean; v_warn numeric; v_notify boolean; v_pct numeric;
BEGIN
    IF public.nizam_uid() IS NULL OR api.current_tenant() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501', detail = jsonb_build_object('code', 'auth.not_authenticated', 'values', '{}'::jsonb)::text;
    END IF;
    v_tenant := api.current_tenant();
    SELECT * INTO c FROM customers WHERE id = p_customer AND tenant_id = v_tenant;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'العميل غير موجود.'); END IF;
    IF coalesce(trim(p_invoice_no),'') = '' THEN RETURN jsonb_build_object('ok', false, 'error', 'رقم الفاتورة مطلوب.'); END IF;
    IF p_invoice_date IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'تاريخ الفاتورة مطلوب.'); END IF;

    cd := coalesce(c.credit_days, 0);
    d := p_invoice_date + cd;
    orig := coalesce(p_amount, 0); amt := orig;
    IF coalesce(c.customer_type,'') = 'export' THEN
        cur := upper(coalesce(c.account_currency, nullif(p_currency,''), 'USD'));
        rate := api.fx_rate(cur, p_invoice_date);
        IF rate IS NULL OR rate <= 0 THEN
            RETURN jsonb_build_object('ok', false, 'error', 'لا يوجد سعر صرف ' || cur || ' لهذا التاريخ.');
        END IF;
        amt := round(orig * rate, 4);
    END IF;

    /* ---------- حاجز حد السحب الشهري ---------- */
    select warn_pct, block_enabled, notify_enabled into v_warn, v_block, v_notify
      from public.credit_settings(v_tenant);
    v_limit := coalesce(c.credit_limit, 0);
    if coalesce(v_block, true) and v_limit > 0
       and coalesce(trim(p_invoice_no),'') not like 'نولون-%' then
        v_drawn := public.credit_drawn(v_tenant, p_customer, p_invoice_date, p_id);
        v_extra := public.credit_override_total(v_tenant, p_customer, p_invoice_date);
        v_cap   := v_limit + v_extra;
        if v_drawn + amt > v_cap + 0.005 then
            v_pct := case when v_cap > 0 then round((v_drawn + amt) * 100.0 / v_cap, 2) else 0 end;
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'credit.limit_exceeded',
                'error', 'حد السحب الشهري للعميل ' || c.name || ' خلص: سحب '
                         || to_char(round(v_drawn,2),'FM999G999G999G990D00') || ' من حد '
                         || to_char(round(v_cap,2),'FM999G999G999G990D00')
                         || '، والفاتورة دي (' || to_char(round(amt,2),'FM999G999G999G990D00')
                         || ') هتعدّيه. ينفع يفتح الشهر الجديد، أو المدير المالي يوافق على تجاوز.',
                'credit', jsonb_build_object(
                    'limit', v_limit, 'extra_approved', v_extra, 'cap', v_cap,
                    'drawn', round(v_drawn,2), 'requested', round(amt,2),
                    'over_by', round(v_drawn + amt - v_cap, 2),
                    'pct_after', v_pct,
                    'month', public.credit_month_start(p_invoice_date)));
        end if;
    end if;

    IF p_id IS NULL THEN
        INSERT INTO customer_invoices (tenant_id, customer_id, invoice_no, invoice_date, due_date, amount, credit_days,
                                       settled_amount, status, currency, original_amount, egp_rate,
                                       exclude_from_overdue_report, overdue_exclusion_reason, notes)
        VALUES (v_tenant, p_customer, trim(p_invoice_no), p_invoice_date, d, amt, cd,
                coalesce(p_settled,0), coalesce(p_status,'مفتوحة'), cur, orig, rate,
                coalesce(p_exclude,false), CASE WHEN p_exclude THEN coalesce(p_reason,'') ELSE '' END,
                coalesce(p_notes,''))
        RETURNING id INTO newid;
    ELSE
        UPDATE customer_invoices SET customer_id = p_customer, invoice_no = trim(p_invoice_no),
               invoice_date = p_invoice_date, due_date = d, amount = amt, credit_days = cd,
               settled_amount = coalesce(p_settled,0), status = coalesce(p_status,'مفتوحة'),
               currency = cur, original_amount = orig, egp_rate = rate,
               exclude_from_overdue_report = coalesce(p_exclude,false),
               overdue_exclusion_reason = CASE WHEN p_exclude THEN coalesce(p_reason,'') ELSE '' END,
               notes = coalesce(p_notes,'')
         WHERE id = p_id AND tenant_id = v_tenant RETURNING id INTO newid;
        IF newid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'الفاتورة غير موجودة.'); END IF;
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', newid);
END $function$;

grant execute on function api.invoice_save(uuid, text, date, uuid, numeric, numeric, text, text, text, boolean, text) to authenticated;

-- =====================================================================
-- ١٣) أنواع الإشعارات الجديدة + تفعيلها لكل الأعضاء الحاليين
-- =====================================================================
insert into public.notification_types(type_key, name_ar, module_ar, section_key, importance, event_desc, is_active, sort_order)
values
  ('credit_limit_warn',    'قرب من حد السحب الشهري', 'العملاء والتحصيلات', 'customers', 'important', 'عميل قرب يخلص حد سحبه من البضاعة في الشهر', true, 75),
  ('credit_limit_reached', 'وصل حد السحب الشهري',    'العملاء والتحصيلات', 'customers', 'urgent',    'عميل خلص حد سحبه الشهري واتوقف عليه الطلبيات', true, 76)
on conflict (type_key) do update
   set name_ar = excluded.name_ar, module_ar = excluded.module_ar,
       section_key = excluded.section_key, importance = excluded.importance,
       event_desc = excluded.event_desc, is_active = true, sort_order = excluded.sort_order;

insert into public.notification_prefs(tenant_id, user_id, type_key, enabled)
select m.tenant_id, m.user_id, t.type_key, true
  from public.memberships m
 cross join public.notification_types t
 where t.type_key in ('credit_limit_warn', 'credit_limit_reached')
   and m.is_active
on conflict (tenant_id, user_id, type_key) do nothing;

-- =====================================================================
-- ١٤) مولّد الإشعارات — بيشتغل كل نص ساعة من الكرون
-- =====================================================================
create or replace function public.notify_credit_limits()
returns integer
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  t record; c record;
  v_warn numeric; v_block boolean; v_notify boolean;
  v_drawn numeric; v_limit numeric; v_extra numeric; v_cap numeric; v_pct numeric;
  v_level text; v_title text; v_body text; v_res jsonb; v_n integer := 0;
  v_month date := public.credit_month_start(current_date);
begin
  for t in select id as tenant_id from public.tenants loop
    begin
      select warn_pct, block_enabled, notify_enabled into v_warn, v_block, v_notify
        from public.credit_settings(t.tenant_id);
      continue when not coalesce(v_notify, true);

      for c in select id, name, credit_limit from public.customers
                where tenant_id = t.tenant_id and coalesce(credit_limit, 0) > 0 loop
        v_limit := c.credit_limit;
        v_drawn := public.credit_drawn(t.tenant_id, c.id, current_date);
        v_extra := public.credit_override_total(t.tenant_id, c.id, current_date);
        v_cap   := v_limit + v_extra;
        v_pct   := case when v_cap > 0 then round(v_drawn * 100.0 / v_cap, 1) else 0 end;

        if v_drawn >= v_cap - 0.005 then v_level := 'reached';
        elsif v_pct >= v_warn then v_level := 'warn';
        else v_level := null; end if;
        continue when v_level is null;

        continue when exists (select 1 from public.credit_limit_alert_log l
                               where l.tenant_id = t.tenant_id and l.customer_id = c.id
                                 and l.month_start = v_month and l.level = v_level);

        if v_level = 'reached' then
          v_title := 'حد السحب الشهري خلص — ' || c.name;
          v_body  := 'العميل ' || c.name || ' وصل '
                  || to_char(round(v_drawn, 2), 'FM999G999G999G990D00') || ' من حد ائتمانه '
                  || to_char(round(v_cap, 2), 'FM999G999G999G990D00')
                  || ' — أي طلبية جديدة عليه متوقفة لحد أول الشهر الجاي.';
        else
          v_title := 'قرب من حد السحب — ' || c.name;
          v_body  := 'العميل ' || c.name || ' سحب '
                  || to_char(round(v_drawn, 2), 'FM999G999G999G990D00') || ' من حد '
                  || to_char(round(v_cap, 2), 'FM999G999G999G990D00') || ' ('
                  || to_char(v_pct, 'FM990D0') || '%) — فاضل '
                  || to_char(round(greatest(v_cap - v_drawn, 0), 2), 'FM999G999G999G990D00') || '.';
        end if;

        v_res := api.notify_send_v2(
                   t.tenant_id, 'credit_limit_' || v_level, v_title, v_body,
                   'credit-limits.html?c=' || c.id::text,
                   jsonb_build_object('customer_id', c.id, 'level', v_level,
                                      'drawn', round(v_drawn, 2), 'limit', round(v_cap, 2),
                                      'pct', v_pct, 'month', v_month));

        if coalesce((v_res->>'targets')::int, 0) > 0 then
          insert into public.credit_limit_alert_log(tenant_id, customer_id, month_start, level, drawn, limit_amount)
          values (t.tenant_id, c.id, v_month, v_level, round(v_drawn, 2), round(v_cap, 2))
          on conflict (tenant_id, customer_id, month_start, level) do nothing;
          v_n := v_n + 1;
        end if;
      end loop;
    exception when others then
      null;
    end;
  end loop;
  return v_n;
end $function$;

grant execute on function public.notify_credit_limits() to service_role;

-- كرون كل نص ساعة
do $do$
begin
  if exists (select 1 from cron.job where jobname = 'rovex-credit-limits') then
    perform cron.unschedule('rovex-credit-limits');
  end if;
  perform cron.schedule('rovex-credit-limits', '*/30 * * * *', 'select public.notify_credit_limits();');
end $do$;
