-- =====================================================================
-- ROVEX · الفرشة · migration 016
--
-- الفرشة = رصيد بضاعة مقدّم للعميل مع عقد السنة (بتتجدد مع كل عقد سنوي).
-- أول مسحوبات العميل بتيجي من الفرشة، ولما مسحوباته توصل قيمتها يبدأ يدفع
-- البضاعة الجديدة عادي. الفرشة ≠ حد السحب الشهري: دي رصيد بيتاكل مرة واحدة
-- في السنة، وده سقف بيتجدد كل شهر.
-- =====================================================================

begin;

create table if not exists public.customer_frasha (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null default api.current_tenant()
                  references public.tenants(id) on delete cascade,
  customer_id   uuid not null references public.customers(id) on delete cascade,
  contract_year integer not null,
  amount        numeric(14,2) not null check (amount >= 0),
  start_date    date not null,
  note          text not null default '',
  created_by    uuid default public.nizam_uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tenant_id, customer_id, contract_year)
);

create index if not exists customer_frasha_lookup_idx
  on public.customer_frasha (tenant_id, customer_id, contract_year desc);

alter table public.customer_frasha enable row level security;
alter table public.customer_frasha force row level security;
drop policy if exists tenant_isolation on public.customer_frasha;
create policy tenant_isolation on public.customer_frasha
  for all using (tenant_id = api.current_tenant())
  with check (tenant_id = api.current_tenant());
grant select on public.customer_frasha to authenticated;

-- المسحوب من الفرشة = فواتير البضاعة من بداية العقد لحد آخر سنة عقد
create or replace function public.frasha_drawn(
  p_tenant uuid, p_customer uuid, p_start date)
returns numeric
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(sum(coalesce(i.amount, 0)), 0)
    from public.customer_invoices i
   where i.tenant_id = p_tenant
     and i.customer_id = p_customer
     and i.invoice_date >= p_start
     and i.invoice_date <  (p_start + interval '1 year')
     and coalesce(i.status, '') not in ('ملغاة', 'ملغى', 'محذوفة', 'cancelled', 'void')
     and coalesce(i.invoice_no, '') not like 'نولون-%'
$function$;

create or replace function api.customer_frasha_get(p_customer uuid, p_year integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_year integer := coalesce(p_year, extract(year from current_date)::int);
  f record; v_drawn numeric; v_remaining numeric;
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  select * into f from public.customer_frasha
   where tenant_id = v_tenant and customer_id = p_customer and contract_year = v_year;
  if not found then
    return jsonb_build_object('ok', true, 'exists', false, 'year', v_year,
                              'amount', 0, 'drawn', 0, 'remaining', 0, 'pct', 0,
                              'consumed', false, 'start_date', null, 'note', '');
  end if;
  v_drawn := public.frasha_drawn(v_tenant, p_customer, f.start_date);
  v_remaining := greatest(f.amount - v_drawn, 0);
  return jsonb_build_object(
    'ok', true, 'exists', true, 'year', f.contract_year,
    'amount', f.amount, 'drawn', round(v_drawn, 2), 'remaining', round(v_remaining, 2),
    'pct', case when f.amount > 0 then round(v_drawn * 100.0 / f.amount, 2) else 0 end,
    'consumed', (v_drawn >= f.amount - 0.005),
    'start_date', f.start_date, 'note', coalesce(f.note, ''));
end $function$;

create or replace function api.customer_frasha_set(
  p_customer uuid, p_amount numeric, p_year integer default null,
  p_start_date date default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_role text := api.my_role();
  v_year integer := coalesce(p_year, extract(year from current_date)::int);
  v_start date := coalesce(p_start_date, make_date(coalesce(p_year, extract(year from current_date)::int), 1, 1));
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  if v_role not in ('owner', 'accountant', 'finance_manager') then
    return jsonb_build_object('ok', false, 'error', 'تعديل الفرشة للمالك أو المحاسب أو المدير المالي.');
  end if;
  if coalesce(p_amount, -1) < 0 then
    return jsonb_build_object('ok', false, 'error', 'مبلغ الفرشة لازم يكون صفر أو أكبر.');
  end if;
  if not exists (select 1 from public.customers where id = p_customer and tenant_id = v_tenant) then
    return jsonb_build_object('ok', false, 'error', 'العميل غير موجود.');
  end if;

  insert into public.customer_frasha(tenant_id, customer_id, contract_year, amount, start_date, note, created_by)
  values (v_tenant, p_customer, v_year, round(coalesce(p_amount, 0), 2), v_start, coalesce(p_note, ''), public.nizam_uid())
  on conflict (tenant_id, customer_id, contract_year) do update
     set amount = round(coalesce(p_amount, 0), 2),
         start_date = coalesce(p_start_date, public.customer_frasha.start_date),
         note = coalesce(p_note, public.customer_frasha.note),
         updated_at = now();

  return api.customer_frasha_get(p_customer, v_year);
end $function$;

grant execute on function api.customer_frasha_get(uuid, integer) to authenticated;
grant execute on function api.customer_frasha_set(uuid, numeric, integer, date, text) to authenticated;

commit;
