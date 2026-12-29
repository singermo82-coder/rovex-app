-- ROVEX · إدخال حد السحب الشهري بإيد محمد · migration 018
-- محمد (٢٩/١٢): «حد السحب أنا هدخله بإيدي، والفرشة كمان هدخلها بإيدي.»
-- دالة مخصصة لتعديل حد واحد من شاشة حدود الائتمان نفسها، من غير ما تلمس
-- باقي بيانات العميل. نفس صلاحيات تعديل الفرشة.

create or replace function api.credit_limit_set(p_customer uuid, p_limit numeric)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'api'
as $function$
declare
  v_tenant uuid := api.current_tenant();
  v_role text := api.my_role();
  v_old numeric;
begin
  if v_tenant is null then
    raise exception 'لا يوجد مستأجر في السياق.' using errcode = '42501';
  end if;
  if v_role not in ('owner', 'accountant', 'finance_manager') then
    return jsonb_build_object('ok', false, 'error', 'تعديل حد السحب للمالك أو المحاسب أو المدير المالي.');
  end if;
  if p_limit is null or p_limit < 0 then
    return jsonb_build_object('ok', false, 'error', 'الحد لازم يكون صفر أو أكبر.');
  end if;

  select credit_limit into v_old from public.customers
   where id = p_customer and tenant_id = v_tenant;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'العميل غير موجود.');
  end if;

  update public.customers
     set credit_limit = round(p_limit, 2), updated_at = now()
   where id = p_customer and tenant_id = v_tenant;

  return jsonb_build_object('ok', true, 'customer_id', p_customer,
                            'old_limit', coalesce(v_old, 0), 'credit_limit', round(p_limit, 2));
end $function$;

grant execute on function api.credit_limit_set(uuid, numeric) to authenticated;
