-- دوال جديدة جانب الموجودين. مفيش CREATE OR REPLACE على أي فنكشن شغالة.
-- add_customer_v2: نفس add_customer + p_phone / p_tax_number (اختياريين).
-- add_supplier: أول دالة إنشاء مورد.

CREATE OR REPLACE FUNCTION api.add_customer_v2(
    p_name text,
    p_representative text DEFAULT '',
    p_credit_limit numeric DEFAULT 0,
    p_credit_days integer DEFAULT 0,
    p_customer_type text DEFAULT 'local',
    p_account_currency text DEFAULT 'EGP',
    p_status text DEFAULT 'نشط',
    p_notes text DEFAULT '',
    p_phone text DEFAULT NULL,
    p_tax_number text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_name text := btrim(COALESCE(p_name, '')); v_cur text; v_id uuid; v_code integer;
        v_type text := COALESCE(NULLIF(btrim(p_customer_type), ''), 'local');
BEGIN
    IF api.my_role() NOT IN ('owner','accountant') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501', detail = jsonb_build_object('code', 'auth.not_allowed', 'values', '{}'::jsonb)::text;
    END IF;
    IF v_name = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'اسم العميل مطلوب.');
    END IF;
    IF COALESCE(p_credit_limit, 0) < 0 OR COALESCE(p_credit_days, 0) < 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'حد الائتمان وأيام السماح لا يكونان بالسالب.');
    END IF;
    IF v_type NOT IN ('local','export','factory','projects') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'نوع العميل غير معروف.');
    END IF;
    IF v_type = 'export' THEN
        v_cur := upper(COALESCE(NULLIF(p_account_currency, ''), 'USD'));
        IF v_cur NOT IN ('USD','EUR') THEN
            RETURN jsonb_build_object('ok', false, 'error', 'العميل التصديري حسابه بالدولار أو اليورو فقط.');
        END IF;
    ELSE
        v_cur := 'EGP';
    END IF;
    IF EXISTS (SELECT 1 FROM customers WHERE tenant_id = api.current_tenant() AND btrim(name) = v_name) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'يوجد عميل بنفس الاسم بالفعل.');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('customers.legacy:' || api.current_tenant()::text));
    v_code := COALESCE((SELECT max(legacy_id) FROM customers WHERE tenant_id = api.current_tenant()), 0) + 1;

    INSERT INTO customers (tenant_id, legacy_id, name, representative, credit_limit, credit_days, status,
                           customer_type, account_currency, notes, phone, tax_card)
    VALUES (api.current_tenant(), v_code, v_name, btrim(COALESCE(p_representative,'')),
            COALESCE(p_credit_limit, 0), COALESCE(p_credit_days, 0),
            COALESCE(NULLIF(btrim(p_status), ''), 'نشط'), v_type, v_cur,
            COALESCE(p_notes, ''), COALESCE(btrim(p_phone), ''), COALESCE(btrim(p_tax_number), ''))
    RETURNING id INTO v_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id, 'code', v_code, 'name', v_name,
                              'account_currency', v_cur,
                              'phone', COALESCE(btrim(p_phone), ''),
                              'tax_number', COALESCE(btrim(p_tax_number), ''));
END $function$;

CREATE OR REPLACE FUNCTION api.add_supplier(
    p_name text,
    p_phone text DEFAULT NULL,
    p_contact_person text DEFAULT '',
    p_tax_number text DEFAULT NULL,
    p_supply_type text DEFAULT '',
    p_settlement_currency text DEFAULT 'EGP',
    p_credit_days integer DEFAULT 30,
    p_status text DEFAULT 'نشط',
    p_payment_method text DEFAULT '',
    p_notes text DEFAULT ''
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_name text := btrim(COALESCE(p_name, '')); v_id uuid; v_code integer;
BEGIN
    IF api.my_role() NOT IN ('owner','accountant') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501', detail = jsonb_build_object('code', 'auth.not_allowed', 'values', '{}'::jsonb)::text;
    END IF;
    IF v_name = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'اسم المورد مطلوب.');
    END IF;
    IF COALESCE(p_credit_days, 0) < 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'أيام السماح لا تكون بالسالب.');
    END IF;
    IF EXISTS (SELECT 1 FROM suppliers WHERE tenant_id = api.current_tenant() AND btrim(name) = v_name) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'يوجد مورد بنفس الاسم بالفعل.');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('suppliers.legacy:' || api.current_tenant()::text));
    v_code := COALESCE((SELECT max(legacy_id) FROM suppliers WHERE tenant_id = api.current_tenant()), 0) + 1;

    INSERT INTO suppliers (tenant_id, legacy_id, name, phone, contact_person, tax_no, supply_type,
                           settlement_currency, credit_days, status, payment_method, notes)
    VALUES (api.current_tenant(), v_code, v_name, COALESCE(btrim(p_phone), ''),
            COALESCE(btrim(p_contact_person), ''), COALESCE(btrim(p_tax_number), ''),
            COALESCE(btrim(p_supply_type), ''),
            upper(COALESCE(NULLIF(btrim(p_settlement_currency), ''), 'EGP')),
            COALESCE(p_credit_days, 30),
            COALESCE(NULLIF(btrim(p_status), ''), 'نشط'),
            COALESCE(btrim(p_payment_method), ''), COALESCE(p_notes, ''))
    RETURNING id INTO v_id;

    RETURN jsonb_build_object('ok', true, 'id', v_id, 'code', v_code, 'name', v_name);
END $function$;

ALTER FUNCTION api.add_customer_v2(text,text,numeric,integer,text,text,text,text,text,text) OWNER TO erp_owner;
ALTER FUNCTION api.add_supplier(text,text,text,text,text,text,integer,text,text,text) OWNER TO erp_owner;
REVOKE ALL ON FUNCTION api.add_customer_v2(text,text,numeric,integer,text,text,text,text,text,text) FROM public;
REVOKE ALL ON FUNCTION api.add_supplier(text,text,text,text,text,text,integer,text,text,text) FROM public;
GRANT EXECUTE ON FUNCTION api.add_customer_v2(text,text,numeric,integer,text,text,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION api.add_supplier(text,text,text,text,text,text,integer,text,text,text) TO authenticated;
