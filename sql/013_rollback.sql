-- =====================================================================
-- ROVEX · HR module · rollback for migration 013
-- Reverses exactly what 013_hr_shifts_settlement_reports.sql did:
--   1. drops hr.shift_assignment (only if it holds no rows)
--   2. drops the functions 013 created
--   3. restores hr.rule_for, api.hr_rule_param_save and api.hr_rules_list
--      to the exact bodies they had before 013
--   4. removes the six rule_param rows 013 seeded (only where untouched)
--   5. removes the shift_assignment row from permission_table_map
-- Rows in hr.settlement / hr.leave_balance / hr.leave_movement written by
-- 013 are NOT deleted by this file: they are business rows, not schema.
-- A settlement posted to the journal must be reversed by a reversing entry,
-- never by deleting it. The file therefore refuses to run while any
-- settlement it could have created is posted.
-- =====================================================================

do $$
begin
  if to_regclass('hr.shift_assignment') is not null
     and exists (select 1 from hr.shift_assignment) then
    raise exception 'الجدول hr.shift_assignment فيه % صفًا — الرجوع لا يمسح بيانات. فرّغه أولًا أو أوقف الرجوع',
      (select count(*) from hr.shift_assignment);
  end if;
  if exists (select 1 from hr.settlement where journal_entry_id is not null) then
    raise exception 'توجد تسويات مرحّلة — تُعكس بقيد عكسي، مش بحذف. الرجوع متوقف';
  end if;
end $$;

-- 1. the new table
drop table if exists hr.shift_assignment;

-- 2. the functions 013 added
drop function if exists api.hr_shifts();
drop function if exists api.hr_shift_save(jsonb);
drop function if exists api.hr_shift_assign(jsonb);
drop function if exists api.hr_department_save(jsonb);
drop function if exists api.hr_settlement_compute(jsonb);
drop function if exists api.hr_settlement_save(jsonb);
drop function if exists api.hr_settlement_post(jsonb);
drop function if exists api.hr_settlements();
drop function if exists api.hr_opening_balance_save(jsonb);
drop function if exists api.hr_reports(jsonb);
drop function if exists hr.settle_calc(uuid, uuid, date, text, jsonb);

-- 3. restore the three functions 013 replaced -------------------------

-- hr.rule_for: back to no tenant preference (003_hr_engine.sql)
create or replace function hr.rule_for(p_date date)
returns uuid language sql stable as $$
  select id from hr.rule_version
  where effective_from <= p_date and (effective_to is null or effective_to >= p_date)
  order by effective_from desc limit 1
$$;

-- api.hr_rule_param_save: back to void, editing the version it is given
drop function if exists api.hr_rule_param_save(uuid, text, numeric, text);
create or replace function api.hr_rule_param_save(p_version uuid, p_key text, p_value numeric, p_note text default null)
returns void language plpgsql security definer set search_path = hr, api, public as $$
begin
  perform hr.require('hr','approve');
  insert into hr.rule_param (version_id, key, value_num, note, checked_at)
  values (p_version, p_key, p_value, p_note, current_date)
  on conflict (version_id, key) do update set value_num = excluded.value_num, note = excluded.note, checked_at = current_date;
end $$;
grant execute on function api.hr_rule_param_save(uuid, text, numeric, text) to authenticated, service_role;

-- api.hr_rules_list: back to the 005 body (no 'own' key, no tenant filter)
create or replace function api.hr_rules_list()
returns jsonb language plpgsql stable security definer set search_path = hr, api, public as $$
begin
  perform hr.require('hr','view');
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id, 'code', v.code, 'title', v.title_ar, 'from', v.effective_from, 'to', v.effective_to,
      'status', v.status, 'checked_at', v.checked_at, 'sources', v.source_urls, 'laws', v.law_refs,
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
    ) order by v.effective_from desc),'[]'::jsonb)
    from hr.rule_version v);
end $$;

-- 4. the six rule_param rows 013 seeded -------------------------------
--    only removed where the value is still the seeded one: if somebody has
--    since edited the figure from the rules screen, the row stays.
delete from hr.rule_param p
 where p.key in ('gratuity_age','gratuity_rate_first5','gratuity_rate_after',
                 'gratuity_basis','notice_months','unfair_dismissal_months')
   and exists (select 1 from hr.rule_version v where v.id = p.version_id and v.tenant_id is null)
   and (
     (p.key = 'gratuity_age'            and p.value_num = 60)  or
     (p.key = 'gratuity_rate_first5'    and p.value_num = 0.5) or
     (p.key = 'gratuity_rate_after'     and p.value_num = 1.0) or
     (p.key = 'gratuity_basis'          and p.value_num = 0)   or
     (p.key = 'notice_months'           and p.value_num = 3)   or
     (p.key = 'unfair_dismissal_months' and p.value_num = 2)
   );

-- 5. permission map row for the dropped table
delete from public.permission_table_map where table_name = 'shift_assignment' and section_key = 'hr';

-- leave the trigger function alone: dropping the table drops its trigger.
