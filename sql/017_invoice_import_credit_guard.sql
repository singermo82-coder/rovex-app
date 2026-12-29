-- =====================================================================
-- ROVEX · استيراد الفواتير · migration 017
--
-- محمد (٢٩/١٢): «الشاشة دي مهمة جدًا ولازم تعدي الفحص، وعاملها معاملة
-- الإدخال اليدوي». يعني الاستيراد من Excel لازم يخضع لنفس حاجز حد السحب
-- الشهري اللي في api.invoice_save.
--
-- القاعدة: الصفوف اللي في الحد تتحفظ عادي، والصفوف اللي فوقه ماتتحفظش
-- وتظهر في نتيجة الاستيراد بالأرقام (الحد · المسحوب · الفاتورة · الزيادة).
-- التجاوز بنفس مسار اعتماد المدير المالي (credit_limit_overrides).
-- =====================================================================

create or replace function api.invoice_import_commit(p_rows jsonb, p_source text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    r jsonb; cid uuid; c record; cd int; inv_d date; due date;
    cur text; orig numeric; rate numeric; amt numeric; v_tenant uuid;
    inserted int := 0; duplicates int := 0; unmatched int := 0; skipped int := 0;
    blocked int := 0; blocked_rows jsonb := '[]'::jsonb;
    errs jsonb := '[]'::jsonb; msg text;
    v_limit numeric; v_drawn numeric; v_extra numeric; v_cap numeric;
    v_block boolean; v_warn numeric; v_notify boolean; v_inv_no text;
BEGIN
    IF public.nizam_uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501', detail = jsonb_build_object('code', 'auth.not_authenticated', 'values', '{}'::jsonb)::text; END IF;
    IF jsonb_typeof(p_rows) <> 'array' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'لا توجد صفوف للاستيراد.');
    END IF;

    v_tenant := api.current_tenant();
    select warn_pct, block_enabled, notify_enabled into v_warn, v_block, v_notify
      from public.credit_settings(v_tenant);

    FOR r IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
        cid := NULLIF(r ->> 'customer_id', '')::uuid;
        IF cid IS NULL THEN unmatched := unmatched + 1; CONTINUE; END IF;

        BEGIN
            SELECT * INTO c FROM customers WHERE id = cid AND tenant_id = v_tenant;
            IF NOT FOUND THEN unmatched := unmatched + 1; CONTINUE; END IF;
            inv_d := NULLIF(r ->> 'invoice_date', '')::date;
            v_inv_no := trim(coalesce(r ->> 'invoice_no', ''));
            IF inv_d IS NULL OR v_inv_no = '' THEN
                skipped := skipped + 1; CONTINUE;
            END IF;

            -- Credit days are read now, at approval time, like the old commit does.
            cd := coalesce(c.credit_days, 0);
            due := inv_d + cd;
            orig := coalesce((r ->> 'amount')::numeric, 0);
            amt := orig; cur := 'EGP'; rate := 1;
            IF coalesce(c.customer_type, '') = 'export' THEN
                cur := upper(coalesce(c.account_currency, 'USD'));
                rate := api.fx_rate(cur, inv_d);
                IF rate IS NULL OR rate <= 0 THEN
                    RAISE EXCEPTION 'لا يوجد سعر صرف % لتاريخ %', cur, inv_d;
                END IF;
                amt := round(orig * rate, 4);
            END IF;

            /* ---------- نفس حاجز الإدخال اليدوي ---------- */
            v_limit := coalesce(c.credit_limit, 0);
            if coalesce(v_block, true) and v_limit > 0 and v_inv_no not like 'نولون-%' then
                v_drawn := public.credit_drawn(v_tenant, cid, inv_d);
                v_extra := public.credit_override_total(v_tenant, cid, inv_d);
                v_cap   := v_limit + v_extra;
                if v_drawn + amt > v_cap + 0.005 then
                    blocked := blocked + 1;
                    blocked_rows := blocked_rows || jsonb_build_object(
                        'invoice_no', v_inv_no,
                        'customer', c.name,
                        'customer_id', cid,
                        'row_no', coalesce(r ->> 'row_no', ''),
                        'invoice_date', inv_d,
                        'limit', round(v_cap, 2),
                        'drawn', round(v_drawn, 2),
                        'amount', round(amt, 2),
                        'over_by', round(v_drawn + amt - v_cap, 2));
                    errs := errs || jsonb_build_object(
                        'invoice_no', v_inv_no,
                        'customer', c.name,
                        'row_no', coalesce(r ->> 'row_no', ''),
                        'error', 'حد السحب الشهري: المسحوب ' || to_char(round(v_drawn, 2), 'FM999G999G999G990D00')
                                 || ' من حد ' || to_char(round(v_cap, 2), 'FM999G999G999G990D00')
                                 || ' والفاتورة ' || to_char(round(amt, 2), 'FM999G999G999G990D00')
                                 || ' هتعدّيه بـ ' || to_char(round(v_drawn + amt - v_cap, 2), 'FM999G999G999G990D00'));
                    CONTINUE;
                end if;
            end if;

            INSERT INTO customer_invoices (tenant_id, customer_id, invoice_no, invoice_date, due_date,
                                           amount, credit_days, settled_amount, status, currency,
                                           original_amount, egp_rate, source_file, notes, error_codes)
            VALUES (v_tenant, cid, v_inv_no, inv_d, due,
                    amt, cd, 0, 'مفتوحة', cur, orig, rate, coalesce(p_source, ''),
                    CASE WHEN cd = 0 THEN 'لم يتم تحديد مدة الائتمان في دليل العملاء' ELSE '' END,
      CASE WHEN cd = 0 THEN jsonb_build_array(jsonb_build_object('code','invoice_import.no_credit_days','values','{}'::jsonb))
           ELSE '[]'::jsonb END);
            inserted := inserted + 1;
        EXCEPTION
            WHEN unique_violation THEN duplicates := duplicates + 1;
            WHEN OTHERS THEN
                msg := SQLERRM;
                errs := errs || jsonb_build_object('invoice_no', coalesce(r ->> 'invoice_no', ''),
                                                   'customer', coalesce(r ->> 'customer', ''),
                                                   'row_no', coalesce(r ->> 'row_no', ''),
                                                   'error', msg);
        END;
    END LOOP;

    INSERT INTO invoice_import_log (tenant_id, source_file, inserted_count, duplicate_count,
                                    unmatched_count, skipped_count, errors, imported_by)
    VALUES (v_tenant, coalesce(p_source, ''), inserted, duplicates, unmatched,
            skipped, errs, coalesce(public.nizam_email(), ''));

    RETURN jsonb_build_object('ok', true, 'inserted', inserted, 'duplicates', duplicates,
                              'unmatched', unmatched, 'skipped', skipped, 'errors', errs,
                              'blocked', blocked, 'credit_blocked', blocked_rows);
END $function$;

grant execute on function api.invoice_import_commit(jsonb, text) to authenticated;
