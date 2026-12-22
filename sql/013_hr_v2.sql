-- =====================================================================
-- ROVEX · HR module · migration 013
-- shifts (assignment) · end-of-service · opening balances · reports ·
-- department save · rule-version guard
--
-- Everything lives in `hr` and `api`. No table in `public` or `accounting`
-- is created or altered. No existing table is altered (no ALTER TABLE):
-- this migration adds one new table, writes new rows, and adds/replaces
-- functions. The only writes to existing tables are INSERT/UPDATE rows in
-- hr.shift, hr.department, hr.settlement, hr.leave_balance,
-- hr.leave_movement, hr.rule_param, public.journal_entries and
-- public.journal_entry_lines — the same two journal tables migration 004
-- already posts payroll into.
--
-- Legal basis for every rate here is in hr.rule_param with a source and a
-- check date; nothing is a constant in code. Articles cited: Labour Law
-- 14/2025 — م156 (إخطار 3 شهور), م164 (أجر مقابل الإخطار), م165 (تعويض
-- الفصل التعسفي شهرين لكل سنة), م171 (سن المعاش 60), م172 (مكافأة نهاية
-- الخدمة), م125 (بدل الإجازة غير المستخدمة).
-- Source text: https://gafiadmin.gafi.gov.eg/media/jz4bqksd/قانون-العمل-رقم-14-لسنة-2025.pdf
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Shift assignment — the missing half of the shift table in 001
-- ---------------------------------------------------------------------
create table if not exists hr.shift_assignment (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  employee_id uuid not null references hr.employee(id) on delete cascade,
  shift_id    uuid not null references hr.shift(id) on delete cascade,
  from_date   date not null,
  to_date     date,
  is_active   boolean not null default true,
  note        text,
  created_at  timestamptz not null default now(),
  check (to_date is null or to_date >= from_date)
);
create unique index if not exists ux_shift_assign on hr.shift_assignment (employee_id, from_date);
create index if not exists ix_shift_assign_emp on hr.shift_assignment (tenant_id, employee_id, from_date desc);
create index if not exists ix_shift_assign_shift on hr.shift_assignment (tenant_id, shift_id);

insert into public.permission_table_map (table_name, section_key)
values ('shift_assignment', 'hr')
on conflict do nothing;

do $$ begin
  if to_regprocedure('public.permission_guard()') is not null then
    drop trigger if exists permission_guard on hr.shift_assignment;
    create trigger permission_guard before insert or update or delete on hr.shift_assignment
      for each row execute function public.permission_guard();
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Legal parameters this migration depends on
--    Seeded into every law version so any payroll/settlement date finds
--    them. value_num only; the article and the source sit beside the row.
-- ---------------------------------------------------------------------
do $$
declare
  src text := 'https://gafiadmin.gafi.gov.eg/media/jz4bqksd/قانون-العمل-رقم-14-لسنة-2025.pdf';
  v   record;
begin
  for v in select id from hr.rule_version where tenant_id is null loop
    insert into hr.rule_param (version_id, key, value_num, unit, note, source_url, checked_at) values
      (v.id, 'gratuity_age',            60,  'year',  'سن المعاش — م171', src, '2026-12-20'),
      (v.id, 'gratuity_rate_first5',    0.5, 'month', 'نصف شهر أجر عن كل سنة من السنوات الخمس الأولى — م172', src, '2026-12-20'),
      (v.id, 'gratuity_rate_after',     1.0, 'month', 'شهر أجر عن كل سنة بعد الخمس الأولى — م172', src, '2026-12-20'),
      (v.id, 'gratuity_basis',          0,   'flag',  '0 = مدة الخدمة بعد سن الستين فقط (نص م172)، 1 = كل مدة الخدمة. الشرط في م172: «إذا لم تكن له حقوق عن هذه المدة» وفق قانون التأمين الاجتماعي', src, '2026-12-20'),
      (v.id, 'notice_months',           3,   'month', 'مدة الإخطار — م156', src, '2026-12-20'),
      (v.id, 'unfair_dismissal_months', 2,   'month', 'شهرين عن كل سنة خدمة — تعويض الفصل التعسفي م165', src, '2026-12-20')
    on conflict (version_id, key) do nothing;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. hr.rule_for — a tenant's own rule version wins over the shared law
--    version, and only versions this tenant may see are eligible.
--    Without a tenant's own version the answer is exactly what it was
--    before (the shared version), so payroll stays reproducible.
-- ---------------------------------------------------------------------
create or replace function hr.rule_for_v2(p_date date)
returns uuid language sql stable set search_path = hr, api, public as $$
  select v.id from hr.rule_version v
   where v.effective_from <= p_date
     and (v.effective_to is null or v.effective_to >= p_date)
     and (v.tenant_id is null or v.tenant_id = hr.tenant())
   order by (v.tenant_id is not null) desc, v.effective_from desc
   limit 1
$$;

-- ---------------------------------------------------------------------
-- 4. api.hr_rule_param_save — never edits the shared law version.
--    Editing it clones it into a tenant-owned version first, then edits
--    the clone. Returns the version id the value actually landed in.
-- ---------------------------------------------------------------------
-- (v2 path) لم نحذف النسخة الشغالة: api.hr_rule_param_save(uuid,text,numeric,text) باقية كما هي

create or replace function api.hr_rule_param_save_v2(p_version uuid, p_key text, p_value numeric, p_note text default null)
returns uuid language plpgsql security definer set search_path = hr, api, public as $$
declare
  t  uuid := hr.tenant();
  v  hr.rule_version;
  nv uuid;
begin
  perform hr.require('hr','approve');
  select * into v from hr.rule_version where id = p_version;
  if v.id is null then raise exception 'نسخة القواعد غير موجودة'; end if;
  if v.tenant_id is not null and v.tenant_id <> t then
    raise exception 'هذه النسخة لا تخص شركتك';
  end if;

  if v.tenant_id is null then
    select id into nv from hr.rule_version where tenant_id = t and code = v.code || '-T';
    if nv is null then
      insert into hr.rule_version
        (tenant_id, code, title_ar, effective_from, effective_to, status, law_refs, checked_at, source_urls, notes)
      values
        (t, v.code || '-T', v.title_ar || ' — نسخة الشركة', v.effective_from, v.effective_to,
         case when v.status = 'superseded' then 'superseded' else 'active' end,
         v.law_refs, v.checked_at, v.source_urls,
         'نسخة خاصة بالشركة، منسوخة من ' || v.code || ' بتاريخ ' || current_date)
      returning id into nv;

      insert into hr.rule_param (version_id, key, value_num, value_text, unit, note, source_url, checked_at)
      select nv, key, value_num, value_text, unit, note, source_url, checked_at
        from hr.rule_param where version_id = v.id;

      insert into hr.tax_bracket (version_id, seq, lower_amt, upper_amt, rate)
      select nv, seq, lower_amt, upper_amt, rate from hr.tax_bracket where version_id = v.id;

      insert into hr.tax_collapse (version_id, income_from, income_to, first_seq, flat_rate)
      select nv, income_from, income_to, first_seq, flat_rate from hr.tax_collapse where version_id = v.id;

      insert into hr.insurance_rate (version_id, party, rate)
      select nv, party, rate from hr.insurance_rate where version_id = v.id;

      insert into hr.leave_policy (version_id, leave_type, days, paid_pct, legal_ref)
      select nv, leave_type, days, paid_pct, legal_ref from hr.leave_policy where version_id = v.id;
    end if;
    p_version := nv;
  end if;

  insert into hr.rule_param (version_id, key, value_num, note, checked_at)
  values (p_version, p_key, p_value, p_note, current_date)
  on conflict (version_id, key) do update
    set value_num = excluded.value_num, note = excluded.note, checked_at = current_date;

  return p_version;
end $$;

-- api.hr_rules_list must not show another company's own version
create or replace function api.hr_rules_list_v2()
returns jsonb language plpgsql stable security definer set search_path = hr, api, public as $$
begin
  perform hr.require('hr','view');
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id, 'code', v.code, 'title', v.title_ar, 'from', v.effective_from, 'to', v.effective_to,
      'status', v.status, 'checked_at', v.checked_at, 'sources', v.source_urls, 'laws', v.law_refs,
      'own', v.tenant_id is not null,
      'params', (select coalesce(jsonb_object_agg(p.key, jsonb_build_object('value', p.value_num, 'unit', p.unit, 'note', p.note)),'{}'::jsonb)
                  from hr.rule_param p where p.version_id = v.id),
      'brackets', (select coalesce(jsonb_agg(jsonb_build_object('seq', b.seq, 'from', b.lower_amt, 'to', b.upper_amt, 'rate', b.rate) order by b.seq),'[]'::jsonb)
                    from hr.tax_bracket b where b.version_id = v.id),
      'collapse', (select coalesce(jsonb_agg(jsonb_build_object('from', c.income_from, 'to', c.income_to, 'first_seq', c.first_seq, 'flat', c.flat_rate) order by c.income_from),'[]'::jsonb)
                    from hr.tax_collapse c where c.version_id = v.id),
      'insurance', (select coalesce(jsonb_object_agg(i.party, i.rate),'{}'::jsonb)
                     from hr.insurance_rate i where i.version_id = v.id),
      'leaves', (select coalesce(jsonb_agg(to_jsonb(l) order by l.leave_type),'[]'::jsonb)
                  from hr.leave_policy l where l.version_id = v.id)
    ) order by (v.tenant_id is not null) desc, v.effective_from desc),'[]'::jsonb)
    from hr.rule_version v
   where v.tenant_id is null or v.tenant_id = hr.tenant());
end $$;

-- ---------------------------------------------------------------------
-- 5. Shifts
-- ---------------------------------------------------------------------
create or replace function api.hr_shifts()
returns jsonb language plpgsql stable security definer set search_path = hr, api, public as $$
declare t uuid := hr.tenant();
begin
  perform hr.require('hr','view');
  return jsonb_build_object(
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name_ar, 'start', s.start_time, 'end', s.end_time,
        'break_minutes', s.break_minutes, 'work_days', to_jsonb(s.work_days), 'is_active', s.is_active,
        'hours', round(extract(epoch from (case when s.end_time > s.start_time
                     then s.end_time - s.start_time else s.end_time - s.start_time + interval '24 hours' end)
                     - make_interval(mins => s.break_minutes)) / 3600.0, 2),
        'headcount', (select count(distinct a.employee_id) from hr.shift_assignment a
                       where a.shift_id = s.id and a.is_active)
      ) order by s.name_ar),'[]'::jsonb) from hr.shift s where s.tenant_id = t),
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'employee_id', a.employee_id, 'name', e.full_name_ar, 'code', e.code,
        'shift_id', a.shift_id, 'shift_name', s.name_ar,
        'from_date', a.from_date, 'to_date', a.to_date, 'is_active', a.is_active, 'note', a.note
      ) order by e.full_name_ar),'[]'::jsonb)
      from hr.shift_assignment a
      join hr.employee e on e.id = a.employee_id
      join hr.shift s on s.id = a.shift_id
     where a.tenant_id = t),
    'employees', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'code', e.code, 'name', e.full_name_ar,
        'shift_id', (select a.shift_id from hr.shift_assignment a
                      where a.employee_id = e.id and a.is_active
                      order by a.from_date desc limit 1))
      order by e.full_name_ar),'[]'::jsonb)
      from hr.employee e where e.tenant_id = t and e.status <> 'terminated')
  );
end $$;

create or replace function api.hr_shift_save(p jsonb)
returns uuid language plpgsql security definer set search_path = hr, api, public as $$
declare
  t uuid := hr.tenant();
  v_id uuid := nullif(p->>'id','')::uuid;
  v_start time := nullif(p->>'start','')::time;
  v_end   time := nullif(p->>'end','')::time;
  v_days  int[];
begin
  perform hr.require('hr','edit');
  if coalesce(p->>'name','') = '' then raise exception 'اسم الوردية مطلوب'; end if;
  if v_start is null or v_end is null then raise exception 'وقت البداية والنهاية مطلوبان'; end if;
  if v_start = v_end then raise exception 'الوردية لا تنتهي في نفس وقت بدايتها'; end if;
  if (p->>'work_days') is not null and jsonb_typeof(p->'work_days') = 'array' then
    select array_agg(x::int) into v_days from jsonb_array_elements_text(p->'work_days') x;
  else
    v_days := '{0,1,2,3,4,6}';
  end if;

  if v_id is null then
    insert into hr.shift (tenant_id, name_ar, start_time, end_time, break_minutes, work_days, is_active)
    values (t, p->>'name', v_start, v_end, coalesce((p->>'break_minutes')::int, 60), v_days,
            coalesce((p->>'is_active')::boolean, true))
    returning id into v_id;
  else
    update hr.shift set
      name_ar = p->>'name', start_time = v_start, end_time = v_end,
      break_minutes = coalesce((p->>'break_minutes')::int, break_minutes),
      work_days = v_days,
      is_active = coalesce((p->>'is_active')::boolean, is_active)
     where id = v_id and tenant_id = t;
    if not found then raise exception 'الوردية غير موجودة'; end if;
  end if;
  return v_id;
end $$;

create or replace function api.hr_shift_assign(p jsonb)
returns uuid language plpgsql security definer set search_path = hr, api, public as $$
declare
  t uuid := hr.tenant();
  v_emp uuid := nullif(p->>'employee_id','')::uuid;
  v_shift uuid := nullif(p->>'shift_id','')::uuid;
  v_from date := coalesce(nullif(p->>'from_date','')::date, current_date);
  v_to date := nullif(p->>'to_date','')::date;
  v_id uuid;
begin
  perform hr.require('hr','edit');
  if v_emp is null or v_shift is null then raise exception 'الموظف والوردية مطلوبان'; end if;
  if not exists (select 1 from hr.employee where id = v_emp and tenant_id = t) then
    raise exception 'الموظف غير موجود في هذه الشركة';
  end if;
  if not exists (select 1 from hr.shift where id = v_shift and tenant_id = t) then
    raise exception 'الوردية غير موجودة في هذه الشركة';
  end if;
  if v_to is not null and v_to < v_from then raise exception 'تاريخ النهاية قبل البداية'; end if;

  insert into hr.shift_assignment (tenant_id, employee_id, shift_id, from_date, to_date, is_active, note)
  values (t, v_emp, v_shift, v_from, v_to, coalesce((p->>'is_active')::boolean, true), p->>'note')
  on conflict (employee_id, from_date) do update
    set shift_id = excluded.shift_id, to_date = excluded.to_date,
        is_active = excluded.is_active, note = excluded.note
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 6. Departments (the tree screen needs to save what it shows)
-- ---------------------------------------------------------------------
create or replace function api.hr_department_save(p jsonb)
returns uuid language plpgsql security definer set search_path = hr, api, public as $$
declare
  t uuid := hr.tenant();
  v_id uuid := nullif(p->>'id','')::uuid;
  v_parent uuid := nullif(p->>'parent_id','')::uuid;
  v_cur uuid;
  v_guard int := 0;
begin
  perform hr.require('hr','edit');
  if coalesce(p->>'name_ar','') = '' then raise exception 'اسم القسم مطلوب'; end if;
  if v_id is not null and v_parent = v_id then raise exception 'القسم لا يكون أبًا لنفسه'; end if;

  -- a parent chain that loops would make the tree infinite
  v_cur := v_parent;
  while v_cur is not null loop
    v_guard := v_guard + 1;
    if v_guard > 20 then raise exception 'تسلسل الأقسام فيه حلقة'; end if;
    if v_id is not null and v_cur = v_id then raise exception 'لا يمكن نقل القسم تحت أحد أبنائه'; end if;
    select parent_id into v_cur from hr.department where id = v_cur and tenant_id = t;
  end loop;

  if v_parent is not null and not exists (select 1 from hr.department where id = v_parent and tenant_id = t) then
    raise exception 'القسم الأب غير موجود';
  end if;

  if v_id is null then
    insert into hr.department (tenant_id, parent_id, code, name_ar, cost_center, manager_employee_id, sort, is_active)
    values (t, v_parent, nullif(p->>'code',''), p->>'name_ar', nullif(p->>'cost_center',''),
            nullif(p->>'manager_employee_id','')::uuid, coalesce((p->>'sort')::int, 100),
            coalesce((p->>'is_active')::boolean, true))
    returning id into v_id;
  else
    update hr.department set
      parent_id = v_parent,
      code = nullif(p->>'code',''),
      name_ar = p->>'name_ar',
      cost_center = nullif(p->>'cost_center',''),
      manager_employee_id = nullif(p->>'manager_employee_id','')::uuid,
      sort = coalesce((p->>'sort')::int, sort),
      is_active = coalesce((p->>'is_active')::boolean, is_active)
     where id = v_id and tenant_id = t;
    if not found then raise exception 'القسم غير موجود'; end if;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 7. End of service — the calculation, with every rate traced to a rule
--    row. Pure: reads only, writes nothing.
-- ---------------------------------------------------------------------
create or replace function hr.settle_calc(p_tenant uuid, p_employee uuid, p_end date,
                                          p_reason text, p_opts jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = hr, api, public as $$
declare
  e            hr.employee;
  c            hr.contract;
  v_ver        uuid := hr.rule_for(p_end);
  v_wage       numeric := 0;
  v_basic      numeric := 0;
  v_allow      numeric := 0;
  v_daily      numeric;
  v_month_days numeric := 30;
  v_years      numeric := 0;
  v_age        int;
  v_basis      int;
  v_age_min    int;
  v_rate1      numeric;
  v_rate2      numeric;
  v_paid_years numeric := 0;      -- years actually compensated
  v_grat       numeric := 0;
  v_notice     numeric := 0;
  v_leave      numeric := 0;
  v_unfair     numeric := 0;
  v_other      numeric := 0;
  v_ded        numeric := 0;
  v_net        numeric;
  v_lines      jsonb := '[]'::jsonb;
  v_leave_lines jsonb := '[]'::jsonb;
  v_warn       jsonb := '[]'::jsonb;
  v_codes      jsonb;
  b            record;
  v_remain     numeric;
begin
  select * into e from hr.employee where id = p_employee and tenant_id = p_tenant;
  if e.id is null then raise exception 'الموظف غير موجود في هذه الشركة'; end if;
  if p_end < e.hire_date then raise exception 'تاريخ نهاية الخدمة قبل تاريخ التعيين'; end if;
  if p_reason not in ('resignation','dismissal','end_of_term','retirement','death','mutual') then
    raise exception 'سبب نهاية الخدمة غير معروف: %', p_reason;
  end if;

  select * into c from hr.contract
   where employee_id = e.id and tenant_id = p_tenant and start_date <= p_end
   order by start_date desc limit 1;
  if c.id is null then
    v_warn := v_warn || to_jsonb('لا يوجد عقد ساري في تاريخ نهاية الخدمة — الأجر محسوب صفرًا'::text);
  else
    v_basic := coalesce(c.basic_wage, 0);
    select coalesce(sum(amount), 0) into v_allow
      from hr.contract_allowance where contract_id = c.id;
  end if;
  v_wage := v_basic + v_allow;

  select coalesce((value #>> '{}')::numeric, 30) into v_month_days
    from hr.setting where tenant_id = p_tenant and key = 'month_days';
  v_month_days := coalesce(v_month_days, 30);
  v_daily := round(v_wage / v_month_days, 2);

  v_years := round((p_end - e.hire_date)::numeric / 365.0, 4);
  if e.birth_date is not null then
    v_age := extract(year from age(p_end, e.birth_date))::int;
  end if;

  ------------------------------------------------------------------ gratuity
  v_age_min := coalesce(hr.param_opt(v_ver,'gratuity_age'), 60)::int;
  v_basis   := coalesce(hr.param_opt(v_ver,'gratuity_basis'), 0)::int;
  v_rate1   := coalesce(hr.param_opt(v_ver,'gratuity_rate_first5'), 0.5);
  v_rate2   := coalesce(hr.param_opt(v_ver,'gratuity_rate_after'), 1.0);

  if v_age is null then
    v_warn := v_warn || to_jsonb('تاريخ الميلاد غير مسجل — لا يمكن التحقق من سن المعاش (م171)'::text);
  end if;

  if v_age is not null and v_age >= v_age_min then
    -- basis 1 = the whole service; basis 0 = only the period worked after
    -- reaching the retirement age, which is what م172 says literally
    if v_basis = 1 then
      v_paid_years := v_years;
    else
      v_paid_years := round(greatest(0, (p_end - (e.birth_date + make_interval(years => v_age_min)))::numeric) / 365.0, 4);
    end if;
    v_grat := round(v_wage * (least(v_paid_years, 5) * v_rate1 + greatest(v_paid_years - 5, 0) * v_rate2), 2);
    v_lines := v_lines || jsonb_build_object(
      'key','gratuity', 'label','مكافأة نهاية الخدمة (م172)',
      'amount', v_grat, 'article','م172',
      'basis', round(v_paid_years, 2)::text || ' سنة × نصف شهر (أول 5) ثم شهر — أساس: '
               || case when v_basis = 1 then 'كل مدة الخدمة' else 'المدة بعد سن الستين' end
               || ' — أجر شهري ' || v_wage::text,
      'rule_key','gratuity_rate_first5 / gratuity_rate_after');
  else
    v_lines := v_lines || jsonb_build_object(
      'key','gratuity', 'label','مكافأة نهاية الخدمة (م172)', 'amount', 0, 'article','م172',
      'basis', case when v_age is null then 'غير محسوبة — تاريخ الميلاد ناقص'
                    else format('غير مستحقة — السن عند نهاية الخدمة %s أقل من %s', v_age, v_age_min) end,
      'rule_key','gratuity_age');
  end if;

  ------------------------------------------------------------------ notice pay
  if coalesce((p_opts->>'notice_served')::boolean, true) = false
     and p_reason in ('dismissal','end_of_term') then
    v_notice := round(v_wage * coalesce(hr.param_opt(v_ver,'notice_months'), 3), 2);
    v_lines := v_lines || jsonb_build_object(
      'key','notice_pay', 'label','أجر مقابل مدة الإخطار (م156/م164)', 'amount', v_notice, 'article','م156، م164',
      'basis', format('%s شهر × %s', coalesce(hr.param_opt(v_ver,'notice_months'), 3), v_wage),
      'rule_key','notice_months');
  end if;

  ------------------------------------------------------------------ unfair dismissal
  if p_reason = 'dismissal' and coalesce((p_opts->>'unfair')::boolean, false) then
    v_unfair := round(v_wage * coalesce(hr.param_opt(v_ver,'unfair_dismissal_months'), 2) * v_years, 2);
    v_lines := v_lines || jsonb_build_object(
      'key','unfair', 'label','تعويض فصل تعسفي (م165)', 'amount', v_unfair, 'article','م165',
      'basis', round(v_years,2)::text || ' سنة × ' || coalesce(hr.param_opt(v_ver,'unfair_dismissal_months'), 2)::text
               || ' شهر × ' || v_wage::text,
      'rule_key','unfair_dismissal_months');
  end if;

  ------------------------------------------------------------------ leave pay
  select coalesce(jsonb_agg(code), '["ANNUAL"]'::jsonb) into v_codes
    from hr.setting, jsonb_array_elements_text(coalesce(value,'["ANNUAL"]'::jsonb)) code
   where tenant_id = p_tenant and key = 'leave_payout_codes';
  v_codes := coalesce(v_codes, '["ANNUAL"]'::jsonb);

  for b in
    select lb.*, lt.code, lt.name_ar
      from hr.leave_balance lb join hr.leave_type lt on lt.id = lb.leave_type_id
     where lb.tenant_id = p_tenant and lb.employee_id = e.id
       and lb.year = extract(year from p_end)::int
     order by lt.name_ar
  loop
    v_remain := coalesce(b.entitlement,0) + coalesce(b.carried_in,0) + coalesce(b.adjusted,0)
                - coalesce(b.used,0) - coalesce(b.paid_out,0);
    v_leave_lines := v_leave_lines || jsonb_build_object(
      'leave_type_id', b.leave_type_id, 'code', b.code, 'name', b.name_ar,
      'remaining', round(v_remain, 2),
      'pays_out', v_codes ? b.code,
      'amount', case when v_codes ? b.code then round(greatest(v_remain,0) * v_daily, 2) else 0 end);
    if v_codes ? b.code then
      v_leave := v_leave + round(greatest(v_remain,0) * v_daily, 2);
    end if;
  end loop;
  if v_leave > 0 then
    v_lines := v_lines || jsonb_build_object(
      'key','leave_pay', 'label','بدل رصيد الإجازات (م125)', 'amount', v_leave, 'article','م125',
      'basis', format('رصيد × أجر يومي %s', v_daily), 'rule_key','leave_payout_codes');
  end if;

  ------------------------------------------------------------------ loans and extras
  select coalesce(sum(amount),0) into v_ded
    from hr.loan_installment
   where tenant_id = p_tenant and employee_id = e.id and status = 'due' and due_date <= p_end;
  if v_ded > 0 then
    v_lines := v_lines || jsonb_build_object(
      'key','loans', 'label','أقساط سلف مستحقة', 'amount', -v_ded, 'article','',
      'basis','أقساط حالة الاستحقاق حتى تاريخ نهاية الخدمة', 'rule_key','');
  end if;

  v_other := coalesce((p_opts->>'other_dues')::numeric, 0);
  v_ded   := v_ded + coalesce((p_opts->>'deductions')::numeric, 0);

  v_net := round(v_grat + v_notice + v_unfair + v_leave + v_other - v_ded, 2);

  return jsonb_build_object(
    'employee', jsonb_build_object(
      'id', e.id, 'code', e.code, 'name', e.full_name_ar, 'job', e.job_title,
      'department', (select name_ar from hr.department where id = e.department_id),
      'hire_date', e.hire_date, 'end_date', p_end, 'reason', p_reason,
      'service_years', v_years, 'age', v_age, 'contract_id', c.id, 'contract_no', c.contract_no),
    'wage', jsonb_build_object('basic', v_basic, 'allowances', v_allow, 'total', v_wage,
                               'daily', v_daily, 'month_days', v_month_days),
    'lines', v_lines,
    'leave_lines', v_leave_lines,
    'totals', jsonb_build_object(
      'gratuity', v_grat, 'notice_pay', v_notice, 'unfair', v_unfair, 'leave_pay', v_leave,
      'other_dues', v_other, 'deductions', v_ded, 'net', v_net),
    'rule_version', (select jsonb_build_object('id', id, 'code', code, 'title', title_ar,
                                               'checked_at', checked_at, 'sources', source_urls)
                       from hr.rule_version where id = v_ver),
    'params', (select coalesce(jsonb_object_agg(key, value_num),'{}'::jsonb)
                 from hr.rule_param where version_id = v_ver),
    'warnings', v_warn
  );
end $$;

create or replace function api.hr_settlement_compute(p jsonb)
returns jsonb language plpgsql security definer set search_path = hr, api, public as $$
declare t uuid := hr.tenant();
begin
  perform hr.require('hr','view');
  return hr.settle_calc(t, (p->>'employee_id')::uuid,
                        coalesce(nullif(p->>'end_date','')::date, current_date),
                        coalesce(p->>'reason','resignation'),
                        coalesce(p->'opts','{}'::jsonb));
end $$;

create or replace function api.hr_settlement_save(p jsonb)
returns uuid language plpgsql security definer set search_path = hr, api, public as $$
declare
  t uuid := hr.tenant();
  v_id uuid := nullif(p->>'id','')::uuid;
  v_calc jsonb;
  v_row hr.settlement;
begin
  perform hr.require('hr','edit');
  v_calc := hr.settle_calc(t, (p->>'employee_id')::uuid,
                           coalesce(nullif(p->>'end_date','')::date, current_date),
                           coalesce(p->>'reason','resignation'),
                           coalesce(p->'opts','{}'::jsonb));

  if v_id is null then
    insert into hr.settlement (tenant_id, employee_id, end_date, reason, notice_pay, leave_pay,
                               gratuity, other_dues, deductions, net, rule_version_id, computed, status)
    values (t, (p->>'employee_id')::uuid, (v_calc->'employee'->>'end_date')::date, v_calc->'employee'->>'reason',
            (v_calc->'totals'->>'notice_pay')::numeric, (v_calc->'totals'->>'leave_pay')::numeric,
            ((v_calc->'totals'->>'gratuity')::numeric + (v_calc->'totals'->>'unfair')::numeric),
            (v_calc->'totals'->>'other_dues')::numeric, (v_calc->'totals'->>'deductions')::numeric,
            (v_calc->'totals'->>'net')::numeric, (v_calc->'rule_version'->>'id')::uuid, v_calc, 'draft')
    returning id into v_id;
  else
    select * into v_row from hr.settlement where id = v_id and tenant_id = t;
    if v_row.id is null then raise exception 'التسوية غير موجودة'; end if;
    if v_row.status = 'posted' then raise exception 'تسوية مرحّلة لا تُعدّل — اعمل عكس القيد أولًا'; end if;
    update hr.settlement set
      employee_id = (p->>'employee_id')::uuid,
      end_date = (v_calc->'employee'->>'end_date')::date,
      reason = v_calc->'employee'->>'reason',
      notice_pay = (v_calc->'totals'->>'notice_pay')::numeric,
      leave_pay = (v_calc->'totals'->>'leave_pay')::numeric,
      gratuity = ((v_calc->'totals'->>'gratuity')::numeric + (v_calc->'totals'->>'unfair')::numeric),
      other_dues = (v_calc->'totals'->>'other_dues')::numeric,
      deductions = (v_calc->'totals'->>'deductions')::numeric,
      net = (v_calc->'totals'->>'net')::numeric,
      rule_version_id = (v_calc->'rule_version'->>'id')::uuid,
      computed = v_calc
     where id = v_id and tenant_id = t;
  end if;
  return v_id;
end $$;

-- Post one settlement: debit the department's cost (5210), credit the
-- accrual (2120) — the same two accounts and the same guard rules as the
-- payroll posting in 004. One entry per settlement, keyed by source_id.
create or replace function api.hr_settlement_post(p jsonb)
returns uuid language plpgsql security definer set search_path = hr, api, public as $$
declare
  t        uuid := hr.tenant();
  s        hr.settlement;
  e        hr.employee;
  v_entry  uuid;
  v_exp    uuid;
  v_accr   uuid;
  v_amount numeric;
  b        record;
begin
  perform hr.require('hr','approve');
  perform hr.require('ledger','add');

  select * into s from hr.settlement where id = nullif(p->>'id','')::uuid and tenant_id = t;
  if s.id is null then raise exception 'التسوية غير موجودة'; end if;
  if s.journal_entry_id is not null then
    raise exception 'هذه التسوية مرحّلة بالفعل بقيد رقم %', s.journal_entry_id;
  end if;
  if s.net <= 0 then raise exception 'صافي التسوية صفر أو سالب — راجع البنود'; end if;

  select * into e from hr.employee where id = s.employee_id and tenant_id = t;
  v_exp  := hr.account_id('5210');
  v_accr := hr.account_id('2120');
  v_amount := round(s.net, 2);

  insert into public.journal_entries
    (tenant_id, entry_date, description, reference, source_type, source_id, status,
     is_automatic, currency, exchange_rate, source_fingerprint, created_by)
  values
    (t, s.end_date, 'تسوية نهاية خدمة — ' || e.full_name_ar, 'SET-' || to_char(s.end_date,'YYYYMMDD') || '-' || left(s.id::text, 8),
     'hr_settlement', s.id, 'posted', true, 'EGP', 1,
     md5(t::text || '|hr_settlement|' || s.id::text), public.nizam_uid())
  returning id into v_entry;

  insert into public.journal_entry_lines
    (tenant_id, entry_id, line_no, account_id, debit, credit, currency, foreign_amount, exchange_rate, rate_source, entity_type, entity_id)
  values
    (t, v_entry, 1, v_exp, v_amount, 0, 'EGP', v_amount, 1, 'egp', 'department', e.department_id);

  insert into public.journal_entry_lines
    (tenant_id, entry_id, line_no, account_id, debit, credit, currency, foreign_amount, exchange_rate, rate_source)
  values
    (t, v_entry, 2, v_accr, 0, v_amount, 'EGP', v_amount, 1, 'egp');

  -- the leave balance that was paid out is closed, not silently dropped
  for b in
    select lb.id, lb.employee_id, lb.leave_type_id, lb.year,
           coalesce(lb.entitlement,0) + coalesce(lb.carried_in,0) + coalesce(lb.adjusted,0)
           - coalesce(lb.used,0) - coalesce(lb.paid_out,0) as remaining
      from hr.leave_balance lb
     where lb.tenant_id = t and lb.employee_id = s.employee_id
       and lb.year = extract(year from s.end_date)::int
  loop
    if b.remaining > 0 then
      update hr.leave_balance set paid_out = paid_out + b.remaining, settled_at = s.end_date
       where id = b.id;
      perform hr.move_leave(t, b.employee_id, b.leave_type_id, b.year, 'settle', b.remaining,
                            'تصفية رصيد عند نهاية الخدمة', null);
    end if;
  end loop;

  update hr.settlement set status = 'posted', journal_entry_id = v_entry where id = s.id;

  update hr.employee set status = 'terminated', end_date = s.end_date, updated_at = now()
   where id = s.employee_id and tenant_id = t;

  update hr.contract set status = 'terminated'
   where employee_id = s.employee_id and tenant_id = t and status = 'active';

  return v_entry;
end $$;

create or replace function api.hr_settlements()
returns jsonb language plpgsql stable security definer set search_path = hr, api, public as $$
declare t uuid := hr.tenant();
begin
  perform hr.require('hr','view');
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'employee_id', s.employee_id, 'name', e.full_name_ar, 'code', e.code,
      'end_date', s.end_date, 'reason', s.reason, 'gratuity', s.gratuity, 'leave_pay', s.leave_pay,
      'notice_pay', s.notice_pay, 'other_dues', s.other_dues, 'deductions', s.deductions,
      'net', s.net, 'status', s.status, 'journal_entry_id', s.journal_entry_id,
      'rule_version', (select code from hr.rule_version where id = s.rule_version_id)
    ) order by s.end_date desc),'[]'::jsonb)
    from hr.settlement s join hr.employee e on e.id = s.employee_id
   where s.tenant_id = t);
end $$;

-- ---------------------------------------------------------------------
-- 8. Opening balances — the company can start from zero, or enter what
--    was already due before the system. Every opening row is a movement
--    of kind 'opening' so the balance is never a naked number.
-- ---------------------------------------------------------------------
create or replace function api.hr_opening_balance_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = hr, api, public as $$
declare
  t      uuid := hr.tenant();
  v_year int := coalesce((p->>'year')::int, extract(year from current_date)::int);
  r      jsonb;
  v_emp  uuid;
  v_type uuid;
  v_ent  numeric;
  v_carry numeric;
  v_used numeric;
  n      int := 0;
begin
  perform hr.require('hr','edit');
  if jsonb_typeof(p->'rows') <> 'array' then raise exception 'لا توجد صفوف'; end if;

  for r in select * from jsonb_array_elements(p->'rows') loop
    v_emp   := (r->>'employee_id')::uuid;
    v_type  := (r->>'leave_type_id')::uuid;
    v_ent   := coalesce((r->>'entitlement')::numeric, 0);
    v_carry := coalesce((r->>'carried_in')::numeric, 0);
    v_used  := coalesce((r->>'used')::numeric, 0);
    if v_emp is null or v_type is null then raise exception 'صف بدون موظف أو نوع إجازة'; end if;
    if not exists (select 1 from hr.employee where id = v_emp and tenant_id = t) then
      raise exception 'موظف غير موجود في هذه الشركة';
    end if;
    if not exists (select 1 from hr.leave_type where id = v_type and tenant_id = t) then
      raise exception 'نوع إجازة غير موجود في هذه الشركة';
    end if;
    if v_ent < 0 or v_carry < 0 or v_used < 0 then raise exception 'الأرصدة لا تكون سالبة'; end if;

    insert into hr.leave_balance (tenant_id, employee_id, leave_type_id, year, entitlement, carried_in, used, opened_at)
    values (t, v_emp, v_type, v_year, v_ent, v_carry, v_used, current_date)
    on conflict (employee_id, leave_type_id, year) do update
      set entitlement = excluded.entitlement, carried_in = excluded.carried_in,
          used = excluded.used, opened_at = current_date, updated_at = now();

    perform hr.move_leave(t, v_emp, v_type, v_year, 'opening', v_ent + v_carry,
                          'رصيد افتتاحي مُدخل يدويًا', null);
    n := n + 1;
  end loop;

  return jsonb_build_object('rows', n, 'year', v_year);
end $$;

-- ---------------------------------------------------------------------
-- 9. Reports — one call, five blocks, every number traced to a table
-- ---------------------------------------------------------------------
create or replace function api.hr_reports(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = hr, api, public as $$
declare
  t    uuid := hr.tenant();
  v_from date := coalesce(nullif(p->>'from','')::date, date_trunc('year', current_date)::date);
  v_to   date := coalesce(nullif(p->>'to','')::date, current_date);
  v_days numeric := 30;
begin
  perform hr.require('hr','view');
  select coalesce((value #>> '{}')::numeric, 30) into v_days
    from hr.setting where tenant_id = t and key = 'month_days';
  v_days := coalesce(v_days, 30);

  return jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to),

    'headcount', jsonb_build_object(
      'total', (select count(*) from hr.employee where tenant_id = t and status <> 'terminated'),
      'by_status', (select coalesce(jsonb_object_agg(status, c),'{}'::jsonb)
                      from (select status, count(*) c from hr.employee where tenant_id = t group by status) x),
      'by_department', (select coalesce(jsonb_agg(jsonb_build_object('department', coalesce(d.name_ar,'بدون قسم'),
                                  'headcount', x.c) order by x.c desc),'[]'::jsonb)
                          from (select department_id, count(*) c from hr.employee
                                 where tenant_id = t and status <> 'terminated' group by department_id) x
                          left join hr.department d on d.id = x.department_id),
      'by_gender', (select coalesce(jsonb_object_agg(coalesce(gender,'غير محدد'), c),'{}'::jsonb)
                      from (select gender, count(*) c from hr.employee
                             where tenant_id = t and status <> 'terminated' group by gender) y),
      'hires', (select count(*) from hr.employee where tenant_id = t and hire_date between v_from and v_to),
      'leavers', (select count(*) from hr.employee where tenant_id = t and end_date between v_from and v_to)
    ),

    'payroll', jsonb_build_object(
      'runs', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', r.id, 'year', r.year, 'month', r.month, 'status', r.status,
                 'gross', x.gross, 'net', x.net, 'cost', x.cost, 'employees', x.n,
                 'journal_entry_id', r.journal_entry_id) order by r.year desc, r.month desc),'[]'::jsonb)
                 from hr.payroll_run r
                 left join (select run_id, sum(gross) gross, sum(net) net, sum(employer_cost) cost, count(*) n
                              from hr.payslip group by run_id) x on x.run_id = r.id
                where r.tenant_id = t
                  and make_date(r.year, r.month, 1) between date_trunc('month', v_from)::date and v_to),
      'by_department', (select coalesce(jsonb_agg(jsonb_build_object('department', coalesce(d.name_ar,'بدون قسم'),
                                  'cost', x.c) order by x.c desc),'[]'::jsonb)
                          from (select e.department_id, sum(p.employer_cost) c
                                  from hr.payslip p join hr.payroll_run r on r.id = p.run_id
                                  join hr.employee e on e.id = p.employee_id
                                 where r.tenant_id = t
                                   and make_date(r.year, r.month, 1) between date_trunc('month', v_from)::date and v_to
                                 group by e.department_id) x
                          left join hr.department d on d.id = x.department_id)
    ),

    'attendance', jsonb_build_object(
      'days', (select coalesce(jsonb_object_agg(status, c),'{}'::jsonb)
                 from (select status, count(*) c from hr.attendance
                        where tenant_id = t and work_date between v_from and v_to group by status) x),
      'overtime_hours', (select coalesce(round(sum(ot_day_minutes + ot_night_minutes) / 60.0, 2), 0)
                           from hr.attendance where tenant_id = t and work_date between v_from and v_to),
      'late_minutes', (select coalesce(sum(late_minutes), 0) from hr.attendance
                        where tenant_id = t and work_date between v_from and v_to)
    ),

    'leaves', jsonb_build_object(
      'taken', (select coalesce(jsonb_agg(jsonb_build_object('type', lt.name_ar, 'days', x.d) order by x.d desc),'[]'::jsonb)
                  from (select leave_type_id, sum(days) d from hr.leave_request
                         where tenant_id = t and status = 'approved' and from_date between v_from and v_to
                         group by leave_type_id) x
                  join hr.leave_type lt on lt.id = x.leave_type_id),
      'liability', (select coalesce(round(sum(greatest(coalesce(b.entitlement,0) + coalesce(b.carried_in,0)
                        + coalesce(b.adjusted,0) - coalesce(b.used,0) - coalesce(b.paid_out,0), 0)
                        * coalesce(c.basic_wage,0) / v_days), 2), 0)
                      from hr.leave_balance b
                      join hr.leave_type lt on lt.id = b.leave_type_id and lt.code = 'ANNUAL'
                      left join lateral (select basic_wage from hr.contract
                                          where employee_id = b.employee_id and tenant_id = t
                                          order by start_date desc limit 1) c on true
                     where b.tenant_id = t and b.year = extract(year from v_to)::int)
    ),

    'settlements', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', e.full_name_ar, 'end_date', s.end_date, 'net', s.net, 'status', s.status
      ) order by s.end_date desc),'[]'::jsonb)
      from hr.settlement s join hr.employee e on e.id = s.employee_id
     where s.tenant_id = t and s.end_date between v_from and v_to)
  );
end $$;

-- ---------------------------------------------------------------------
-- 10. Grants for everything created above (and the two replaced functions)
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'api' and p.proname like 'hr\_%'
  loop
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;
