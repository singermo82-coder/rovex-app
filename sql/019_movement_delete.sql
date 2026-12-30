-- =====================================================================
-- ROVEX · حذف حركة من كشف حساب العميل — migration 019
--
-- محمد (٣٠/١٢): «في كشف حساب العميل محتاج زرار حذف جنب كل عملية.»
--
-- القاعدة: مفيش حذف مباشر من الشاشة. كل حذف بيمر من هنا:
--   ١) movement_delete_check  → بيورّي اللي هيتغير والمانع، من غير أي كتابة
--   ٢) movement_delete        → بيعيد الفحص، بيأرشف الصف كامل، وبعدها ينفّذ
--   ٣) movement_restore       → بيرجّع الحركة من الأرشيف
--
-- كائنات جديدة كلها. صفر CREATE OR REPLACE على أي فنكشن شغالة.
--
-- ملاحظتان مهمتان قبل التنفيذ (اتأكدت منهم من سكيما public):
--   • مفيش جدول إقفال فترات/أقفال محاسبية في الداتابيز (الموجود fiscal_openings
--     و fiscal_opening_status وبس) — فحاجز «فترة مقفولة» **مش موجود هنا** لأنه
--     مش موجود في الداتابيز، ومش هنخترع حاجز وهمي.
--   • الحذف الفعلي بيعيد استخدام مسار التطبيق نفسه:
--       invoice    → api.invoice_delete(p_id)
--       collection → api.cancel_collection(p_id, p_reason)  ← مسار التطبيق نفسه
--                    (توقيع مؤكد من collections.html سطر ٢٤٥) — مش UPDATE خام
--       adjustment → **مرفوض في النسخة دي**: مش متأكد إن ليه قيد في الدفتر،
--                    ومش هنعمل DELETE خام يسيب الدفتر مش متسق
-- =====================================================================

-- ١) جدول الأرشيف — الصف كامل + التخصيصات المرتبطة + أرقام قبل/بعد
create table if not exists public.movement_archive (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null default api.current_tenant()
                     references public.tenants(id) on delete cascade,
  customer_id      uuid not null references public.customers(id) on delete cascade,
  entity_type      text not null check (entity_type in ('invoice','collection','adjustment')),
  entity_id        uuid not null,
  payload          jsonb not null,             -- الصف كامل + invoice_allocations المرتبطة
  reason           text not null,
  ar_before        numeric,
  ar_after         numeric,
  overdue_before   numeric,
  overdue_after    numeric,
  deleted_by       uuid not null default public.nizam_uid(),
  deleted_role     text,
  deleted_at       timestamptz not null default now(),
  restored_at      timestamptz,
  restored_by      uuid,
  restore_note     text
);

create index if not exists movement_archive_lookup_idx
  on public.movement_archive (tenant_id, customer_id, deleted_at desc);

alter table public.movement_archive enable row level security;
alter table public.movement_archive force row level security;
drop policy if exists tenant_isolation on public.movement_archive;
create policy tenant_isolation on public.movement_archive
  for all using (tenant_id = api.current_tenant())
  with check (tenant_id = api.current_tenant());
grant select on public.movement_archive to authenticated;

-- ٢) أرقام العميل كما يقرأها كشف الحساب — نفس المصدر، مش حساب تاني
create or replace function public.movement_snapshot(p_tenant uuid, p_customer uuid, p_asof date)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'api'
as $function$
declare v jsonb;
begin
  v := api.customer_statement(p_customer, make_date(2000,1,1), coalesce(p_asof, current_date));
  if v is null then return jsonb_build_object('ar', null, 'overdue', null, 'ledger', null, 'status', null); end if;
  return jsonb_build_object(
    'ar',      (v->>'closing')::numeric,
    'overdue', (v->>'closing')::numeric,      -- نفس رقم الكشف اللي العميل بيشوفه
    'ledger',  (v->>'ledger_balance')::numeric,
    'status',  v->>'closing_status');
end $function$;

-- ٣) الفحص — بيورّي، ما بيكتبش
create or replace function api.movement_delete_check(p_type text, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_cid uuid; v_amount numeric; v_customer text; v_reason text;
  v_alloc numeric := 0; v_alloc_n int := 0;
  v_blockers jsonb := '[]'::jsonb; v_allowed boolean := true;
  v_snap jsonb;
begin
  if v_tenant is null then
    return jsonb_build_object('ok', false, 'error', 'لا يوجد مستأجر في السياق.');
  end if;
  if p_type not in ('invoice','collection','adjustment') then
    return jsonb_build_object('ok', false, 'error', 'النوع مش مدعوم في النسخة دي: ' || coalesce(p_type,''));
  end if;

  if p_type = 'invoice' then
    select i.customer_id, coalesce(i.grand_total, i.amount), c.name, coalesce(i.status,'')
      into v_cid, v_amount, v_customer, v_reason
      from public.customer_invoices i join public.customers c on c.id = i.customer_id
     where i.id = p_id and i.tenant_id = v_tenant;
    if v_cid is null then return jsonb_build_object('ok', false, 'error', 'الفاتورة غير موجودة.'); end if;
    if v_reason in ('ملغاة','cancelled') then
      v_allowed := false;
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','already_cancelled','message','الفاتورة ملغاة أصلاً.'));
    end if;
    select coalesce(sum(amount),0), count(*) into v_alloc, v_alloc_n
      from public.invoice_allocations where invoice_id = p_id and tenant_id = v_tenant;
    if v_alloc_n > 0 then
      v_allowed := false;
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'code','has_allocations','n', v_alloc_n, 'amount', round(v_alloc,2),
        'message','الفاتورة عليها ' || v_alloc_n || ' تخصيص بإجمالي ' || round(v_alloc,2) || ' — افك التخصيص الأول.'));
    end if;

  elsif p_type = 'collection' then
    select k.customer_id, k.amount, c.name, coalesce(k.status,'')
      into v_cid, v_amount, v_customer, v_reason
      from public.collections k join public.customers c on c.id = k.customer_id
     where k.id = p_id and k.tenant_id = v_tenant;
    if v_cid is null then return jsonb_build_object('ok', false, 'error', 'التحصيل غير موجود.'); end if;
    if v_reason = 'cancelled' then
      v_allowed := false;
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','already_cancelled','message','التحصيل ملغي أصلاً.'));
    end if;
    select coalesce(sum(amount),0), count(*) into v_alloc, v_alloc_n
      from public.invoice_allocations where source_type = 'collection' and source_id = p_id and tenant_id = v_tenant;
    -- التخصيصات هتتحرر مع الحذف (التحصيل بيتلغى مش بيتشال)، فمش مانع

  else
    select a.customer_id, a.amount, c.name, a.adjustment_type
      into v_cid, v_amount, v_customer, v_reason
      from public.customer_adjustments a join public.customers c on c.id = a.customer_id
     where a.id = p_id and a.tenant_id = v_tenant;
    if v_cid is null then return jsonb_build_object('ok', false, 'error', 'التسوية غير موجودة.'); end if;
    v_allowed := false;
    v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
      'code','adjustment_not_supported','message','حذف التسويات مش مدعوم لسه — بيتأكد الأول إن ليها قيد في الدفتر.'));
  end if;

  v_snap := public.movement_snapshot(v_tenant, v_cid, current_date);

  return jsonb_build_object(
    'ok', true, 'allowed', v_allowed, 'blockers', v_blockers,
    'type', p_type, 'id', p_id, 'customer_id', v_cid, 'customer', v_customer,
    'amount', round(v_amount, 2),
    'allocations', jsonb_build_object('n', v_alloc_n, 'amount', round(v_alloc,2)),
    'ar_before', v_snap->'ar', 'overdue_before', v_snap->'overdue',
    'reconciled', false,          -- مفيش عمود تسوية بنكية على الصف؛ الحاجز مش مبني على تخمين
    'reconciled_available', false, -- الشاشة تقول «التسوية البنكية مش متاحة» مش «متطابقة»
    'period_closed', false,       -- TODO: مفيش جدول إقفال فترات — الحاجز يتفتح لما الإقفال يتبني
    'restorable', false);
end $function$;

grant execute on function api.movement_delete_check(text, uuid) to authenticated;

-- ٤) الحذف — بيعيد الفحص، بيأرشف، بعدها ينفّذ
create or replace function api.movement_delete(p_type text, p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_chk jsonb; v_payload jsonb; v_cid uuid; v_after jsonb; v_arch uuid;
begin
  if coalesce(btrim(p_reason),'') = '' then
    return jsonb_build_object('ok', false, 'error', 'سبب الحذف مطلوب.');
  end if;
  if api.my_role() not in ('owner','finance_manager') then
    return jsonb_build_object('ok', false, 'error', 'الحذف للمالك أو المدير المالي فقط.');
  end if;

  v_chk := api.movement_delete_check(p_type, p_id);
  if not coalesce((v_chk->>'ok')::boolean, false) then return v_chk; end if;
  if not coalesce((v_chk->>'allowed')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'الحركة مش قابلة للحذف.', 'blockers', v_chk->'blockers', 'check', v_chk);
  end if;
  v_cid := (v_chk->>'customer_id')::uuid;

  -- الأرشفة الأولى: الصف كامل + التخصيصات
  if p_type = 'invoice' then
    select to_jsonb(i) into v_payload from public.customer_invoices i where i.id = p_id and i.tenant_id = v_tenant;
  elsif p_type = 'collection' then
    select to_jsonb(k) into v_payload from public.collections k where k.id = p_id and k.tenant_id = v_tenant;
  else
    select to_jsonb(a) into v_payload from public.customer_adjustments a where a.id = p_id and a.tenant_id = v_tenant;
  end if;
  if v_payload is null then return jsonb_build_object('ok', false, 'error', 'الحركة غير موجودة.'); end if;
  v_payload := jsonb_build_object(
    'row', v_payload,
    'allocations', coalesce((select jsonb_agg(to_jsonb(x)) from public.invoice_allocations x
                              where x.tenant_id = v_tenant
                                and ((p_type = 'invoice' and x.invoice_id = p_id)
                                  or (p_type = 'collection' and x.source_type = 'collection' and x.source_id = p_id))), '[]'::jsonb));

  insert into public.movement_archive(tenant_id, customer_id, entity_type, entity_id, payload, reason,
                                      ar_before, overdue_before, deleted_role)
  values (v_tenant, v_cid, p_type, p_id, v_payload, btrim(p_reason),
          (v_chk->>'ar_before')::numeric, (v_chk->>'overdue_before')::numeric, api.my_role())
  returning id into v_arch;

  -- التنفيذ — لو فشل، سطر الأرشيف بيتشال (مفيش أرشيف لحركة لسه موجودة)
  BEGIN
  if p_type = 'invoice' then
    perform api.invoice_delete(p_id);
  elsif p_type = 'collection' then
    -- مسار التطبيق نفسه: بيعكس القيد ويفك التخصيصات زي شاشة التحصيلات
    perform api.cancel_collection(p_id, btrim(p_reason));
  else
    raise exception 'حذف التسويات مش مدعوم لسه — مش متأكد إن ليها قيد في الدفتر.';
  end if;
  EXCEPTION WHEN OTHERS THEN
    delete from public.movement_archive where id = v_arch;
    raise;
  END;

  v_after := public.movement_snapshot(v_tenant, v_cid, current_date);
  update public.movement_archive
     set ar_after = (v_after->>'ar')::numeric,
         overdue_after = (v_after->>'overdue')::numeric
   where id = v_arch;

  return jsonb_build_object('ok', true, 'archive_id', v_arch, 'type', p_type, 'id', p_id,
    'ar_before', (v_chk->>'ar_before')::numeric, 'ar_after', (v_after->>'ar')::numeric,
    'overdue_before', (v_chk->>'overdue_before')::numeric, 'overdue_after', (v_after->>'overdue')::numeric,
    'restorable', false);
end $function$;

grant execute on function api.movement_delete(text, uuid, text) to authenticated;

-- ٥) التراجع — بيرجّع الحركة من الأرشيف
create or replace function api.movement_restore(p_archive_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  a public.movement_archive;
begin
  select * into a from public.movement_archive where id = p_archive_id and tenant_id = v_tenant;
  if not found then return jsonb_build_object('ok', false, 'error', 'الأرشيف غير موجود.'); end if;
  if a.restored_at is not null then return jsonb_build_object('ok', false, 'error', 'الحركة اترجعت قبل كده.'); end if;

  -- النسخة دي: مفيش مسار إدخال رسمي مؤكد لكل نوع، فالتراجع مقفول عن قصد.
  -- رجوع الصف بـUPDATE خام بيسيب الدفتر مش متسق (القيد اللي cancel_collection
  -- عكسته مش هيرجع، والتخصيصات اللي اتفكت مش هترجع). فبنرفض بدل ما نعمل غلط.
  return jsonb_build_object(
    'ok', false, 'restorable', false,
    'error', 'التراجع التلقائي مش مفعّل لسه — الحركة محفوظة في الأرشيف كاملة (الصف والتخصيصات) ويمكن إرجاعها يدويًا من سجل الحذف.',
    'archive_id', p_archive_id, 'type', a.entity_type, 'id', a.entity_id,
    'payload_kept', true);
end $function$;

grant execute on function api.movement_restore(uuid) to authenticated;
