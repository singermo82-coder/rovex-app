/* ============================================================================
   مسوّدة — مش متشغّلة ومش مترفّعة على الداتابيز.
   الباج: v_no_activity جوه api.grade_score_v2 بيقرا p_w->>'code' (إعدادات النافذة)
   بدل عدد الفواتير، فالفرع عمره ما بيتفعّل — وعميل بصفر فواتير بياخد A و٩٢.
   الإصلاح هنا: v_no_activity = (p_inv = 0)، والدرجة والـgrade بيرجعوا null،
   وكمان بيرجّع code + message عشان الواجهة تقدر تكتب «مش محسوبة».

   طريقة التبديل (بعد موافقة محمد — مفيش CREATE OR REPLACE على دالة شغالة):
     1) اختبر v3 جانب grade_score_v2 على نفس الشهور وقارن المخرجات.
     2) ALTER FUNCTION api.grade_score_v2(...) RENAME TO grade_score_v2_old;
        ALTER FUNCTION api.grade_score_v3(...) RENAME TO grade_score_v2;
     3) سيب grade_score_v2_old أسبوع كنسخة احتياطية.
   ============================================================================ */
CREATE OR REPLACE FUNCTION api.grade_score_v3(p_customer uuid, p_as_of date, p_w jsonb, p_held numeric, p_tot numeric, p_inv integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'api'
AS $function$
  with x as (
    select coalesce((p_w->'components'->'weeks_overdue'->>'weeks_with_overdue')::numeric, 0) as v_wo,
           coalesce((p_w->>'weeks_in_window')::numeric, 0) as v_wt,
           coalesce((p_w->'components'->'avg_days'->>'avg_week_days')::numeric, 0) as v_wavg,
           coalesce((p_w->'components'->'collection'->>'score')::numeric, 0) as v_cp,
           coalesce(p_held,0) as v_held, coalesce(p_tot,0) as v_tot, coalesce(p_inv,0) as v_inv
  ), y as (
    select x.*, case when x.v_tot > 0 then least(x.v_held / x.v_tot * 100, 100) else 0 end as v_held_pct
      from x
  ), z as (
    select y.*, ((y.v_wt < 4) or (y.v_inv < 3)) as v_provisional,
           (coalesce(p_inv,0) = 0) as v_no_activity   /* كان بيقرا p_w->>'code' — حقل إعدادات مش بيانات، فماكانش بيتفعّل أبدًا */
      from y
  ), s as (
    select z.*,
           case when z.v_no_activity then null
                when z.v_wt = 0 then null
                when z.v_wo = 0 then 0.60*(100 - z.v_held_pct) + 0.40*z.v_cp
                else 0.55*(100 - (z.v_wo / z.v_wt * 100))
                   + 0.25*greatest(0, 100 - z.v_wavg*1.5)
                   + 0.10*(100 - z.v_held_pct) + 0.10*z.v_cp end as v_score
      from z
  ), g as (
    select s.*,
           case when s.v_no_activity then null
                when s.v_wt = 0 then null
                when s.v_wo = 0 then case when s.v_score >= 80 then 'A' else 'B' end
                when s.v_score >= 80 then 'A'
                when s.v_score >= 65 then 'B'
                when s.v_score >= 50 then 'C' else 'D' end as v_grade
      from s
  )
  select jsonb_build_object(
    'customer_id', p_customer, 'as_of', p_as_of,
    'grade', g.v_grade, 'score', round(g.v_score,2),
    'provisional', g.v_provisional,
    'provisional_label', case when g.v_provisional then 'تقييم مبدئي — بيانات غير مكتملة' else null end,
    'code', case when g.v_no_activity then 'grade.no_invoice_activity' else null end,
    'message', case when g.v_no_activity then 'مش محسوبة — مفيش فواتير في الفترة' else null end,
    'data', jsonb_build_object('invoices', g.v_inv, 'weeks_in_window', g.v_wt,
                               'appearances', g.v_wo, 'weeks_pct', round(case when g.v_wt>0 then g.v_wo/g.v_wt*100 end,1),
                               'trade_total', g.v_tot, 'held', g.v_held,
                               'held_pct', round(g.v_held_pct,1), 'collect_pct', g.v_cp,
                               'wavg_days_late', round(g.v_wavg,1)),
    'weights', jsonb_build_object('appearances',55,'days_late',25,'held',10,'collection',10))
    from g;
$function$

