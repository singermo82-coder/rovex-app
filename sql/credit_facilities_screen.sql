/* شاشة التسهيلات في نداء واحد — تجربة على شاشة واحدة.
   قراءة بس: STABLE · SECURITY INVOKER · search_path ثابت · مفيش أي صلاحية زيادة.
   نفس الجداول اللي الصفحة بتقراها بالـREST، بنفس الترتيب، عشان الأرقام تطلع مطابقة. */
create or replace function api.credit_facilities_screen()
returns jsonb
language sql
stable
security invoker
set search_path = public, api
as $fn$
  select jsonb_build_object(
    'facilities', coalesce((select jsonb_agg(to_jsonb(t) order by t.legacy_id) from public.credit_facilities t), '[]'::jsonb),
    'guarantees', coalesce((select jsonb_agg(to_jsonb(t) order by t.expiry_date asc nulls last) from public.facility_guarantees t), '[]'::jsonb),
    'mudarabas', coalesce((select jsonb_agg(to_jsonb(t) order by t.mudaraba_no) from public.facility_mudarabas t), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(t) order by t.payment_date) from public.facility_mudaraba_payments t), '[]'::jsonb),
    'saib', coalesce((select jsonb_agg(to_jsonb(t) order by t.due_date) from public.saib_murabahas t), '[]'::jsonb),
    'rates', coalesce((select jsonb_agg(to_jsonb(t) order by t.effective_date) from public.adib_profit_rates t), '[]'::jsonb),
    'settlements', coalesce((select jsonb_agg(to_jsonb(t) order by t.posting_date) from public.adib_historical_cost_settlements t), '[]'::jsonb),
    'costs', coalesce((select jsonb_agg(to_jsonb(t) order by t.cost_date) from public.adib_finance_cost_actual t), '[]'::jsonb),
    'saibPayments', coalesce((select jsonb_agg(to_jsonb(t) order by t.payment_date) from public.saib_murabaha_payments t), '[]'::jsonb),
    'settings', coalesce((select jsonb_agg(to_jsonb(t)) from public.cashflow_settings t), '[]'::jsonb),
    'banksTable', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from (select id, name, currency from public.bank_accounts) t), '[]'::jsonb),
    'chequesTable', coalesce((select jsonb_agg(to_jsonb(t) order by t.due_date) from (select id, check_no, supplier_id, beneficiary, amount, due_date, status, financing_source from public.bank_future_checks_view) t), '[]'::jsonb),
    'plans', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from (select id, actual_check_id, financing_source, status from public.supplier_check_plans) t), '[]'::jsonb),
    'allocations', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.facility_check_payments t), '[]'::jsonb),
    'suppliers', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from (select id, name from public.suppliers) t), '[]'::jsonb),
    'banks', coalesce((select jsonb_agg(to_jsonb(b)) from api.bank_accounts() b), '[]'::jsonb)
  );
$fn$;

revoke all on function api.credit_facilities_screen() from public;
grant execute on function api.credit_facilities_screen() to authenticated;
