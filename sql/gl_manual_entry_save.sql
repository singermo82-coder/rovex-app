-- قيد اليومية اليدوي. دالة جديدة، مفيش تعديل على أي فنكشن شغالة.
CREATE OR REPLACE FUNCTION api.gl_manual_entry_save(
    p_date date,
    p_desc text,
    p_lines jsonb,
    p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant uuid := api.current_tenant();
    v_key text := btrim(COALESCE(p_idempotency_key, ''));
    v_fp text; v_entry uuid; v_no integer;
    v_dr numeric := 0; v_cr numeric := 0; v_n integer := 0; v_i integer := 0;
    l record; v_acc record; v_one numeric;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'لا يوجد مستأجر في السياق.' USING detail = jsonb_build_object('code','tenant.no_context','values','{}'::jsonb)::text;
    END IF;
    PERFORM api.require_perm('ledger','approve');

    IF v_key = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'مفتاح منع التكرار مطلوب.');
    END IF;
    IF p_date IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'تاريخ القيد مطلوب.');
    END IF;
    IF btrim(COALESCE(p_desc, '')) = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'وصف القيد مطلوب.');
    END IF;
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'القيد محتاج سطرين على الأقل.');
    END IF;

    -- نفس المفتاح = نفس القيد
    v_fp := md5(v_tenant::text || '|manual_entry|' || v_key);
    SELECT id INTO v_entry FROM journal_entries
     WHERE tenant_id = v_tenant AND source_type = 'manual_entry' AND source_fingerprint = v_fp;
    IF v_entry IS NOT NULL THEN
        SELECT legacy_id INTO v_no FROM journal_entries WHERE id = v_entry;
        RETURN jsonb_build_object('ok', true, 'entry_id', v_entry, 'entry_no', v_no, 'duplicate', true);
    END IF;

    FOR l IN SELECT * FROM jsonb_to_recordset(p_lines) AS x(account_code text, debit numeric, credit numeric, memo text) LOOP
        v_n := v_n + 1;
        IF btrim(COALESCE(l.account_code, '')) = '' THEN
            RETURN jsonb_build_object('ok', false, 'error', 'سطر ' || v_n || ': كود الحساب مطلوب.');
        END IF;
        v_one := COALESCE(l.debit, 0) + COALESCE(l.credit, 0);
        IF v_one <= 0 THEN
            RETURN jsonb_build_object('ok', false, 'error', 'سطر ' || v_n || ': لازم مدين أو دائن أكبر من صفر.');
        END IF;
        IF COALESCE(l.debit, 0) < 0 OR COALESCE(l.credit, 0) < 0 THEN
            RETURN jsonb_build_object('ok', false, 'error', 'سطر ' || v_n || ': المبالغ لا تكون بالسالب.');
        END IF;
        SELECT id, is_active, is_postable INTO v_acc FROM chart_of_accounts
         WHERE tenant_id = v_tenant AND btrim(code) = btrim(l.account_code);
        IF NOT FOUND THEN
            RETURN jsonb_build_object('ok', false, 'error', 'سطر ' || v_n || ': حساب غير موجود (' || btrim(l.account_code) || ').');
        END IF;
        IF NOT COALESCE(v_acc.is_active, false) THEN
            RETURN jsonb_build_object('ok', false, 'error', 'سطر ' || v_n || ': الحساب ' || btrim(l.account_code) || ' غير فعّال.');
        END IF;
        IF NOT COALESCE(v_acc.is_postable, false) THEN
            RETURN jsonb_build_object('ok', false, 'error', 'سطر ' || v_n || ': الحساب ' || btrim(l.account_code) || ' مش قابل للترحيل.');
        END IF;
        v_dr := v_dr + COALESCE(l.debit, 0);
        v_cr := v_cr + COALESCE(l.credit, 0);
    END LOOP;

    IF round(v_dr, 2) <> round(v_cr, 2) THEN
        RETURN jsonb_build_object('ok', false,
            'error', 'القيد غير متوازن: مدين ' || to_char(round(v_dr,2),'FM999G999G999G990D00') ||
                     ' · دائن ' || to_char(round(v_cr,2),'FM999G999G990D00'),
            'debit', round(v_dr,2), 'credit', round(v_cr,2), 'diff', round(v_dr - v_cr, 2));
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('journal_entries.legacy:' || v_tenant::text));
    v_no := COALESCE((SELECT max(legacy_id) FROM journal_entries WHERE tenant_id = v_tenant), 0) + 1;

    INSERT INTO journal_entries(tenant_id, legacy_id, entry_date, description, reference, source_type, source_id,
                                status, is_automatic, currency, exchange_rate, source_fingerprint, created_by)
    VALUES (v_tenant, v_no, p_date, btrim(p_desc), 'قيد يدوي', 'manual_entry', gen_random_uuid(),
            'posted', false, 'EGP', 1, v_fp, public.nizam_uid())
    RETURNING id INTO v_entry;

    FOR l IN SELECT * FROM jsonb_to_recordset(p_lines) AS x(account_code text, debit numeric, credit numeric, memo text) LOOP
        v_i := v_i + 1;
        SELECT id INTO v_acc FROM chart_of_accounts
         WHERE tenant_id = v_tenant AND btrim(code) = btrim(l.account_code);
        INSERT INTO journal_entry_lines(tenant_id, entry_id, line_no, account_id, debit, credit,
                                        currency, foreign_amount, exchange_rate, notes, rate_source)
        VALUES (v_tenant, v_entry, v_i, v_acc.id, COALESCE(l.debit,0), COALESCE(l.credit,0),
                'EGP', COALESCE(l.debit,0) + COALESCE(l.credit,0), 1, COALESCE(l.memo,''), 'movement');
    END LOOP;

    RETURN jsonb_build_object('ok', true, 'entry_id', v_entry, 'entry_no', v_no,
                              'debit', round(v_dr,2), 'credit', round(v_cr,2), 'lines', v_n);
END $function$;

ALTER FUNCTION api.gl_manual_entry_save(date, text, jsonb, text) OWNER TO erp_owner;
REVOKE ALL ON FUNCTION api.gl_manual_entry_save(date, text, jsonb, text) FROM public;
GRANT EXECUTE ON FUNCTION api.gl_manual_entry_save(date, text, jsonb, text) TO authenticated;
