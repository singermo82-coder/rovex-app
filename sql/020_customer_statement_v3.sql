-- =====================================================================
-- ROVEX · customer_statement_v3 — migration 020
--
-- نسخة **حرفية** من api.customer_statement (v1) اللي statement.html شغالة بيها،
-- + ٣ حقول زيادة على كل صف: entity_type · entity_id · reconciled.
-- الهدف: زرار حذف الحركة في كشف الحساب.
--
-- صفر تغيير في الأرقام أو الترتيب أو التجميع: نفس الـCTEs، نفس الـORDER BY،
-- نفس closing/debit_total/credit_total. الفرق الوحيد هو المفاتيح الزيادة.
-- كائن جديد باسم جديد — مفيش أي REPLACE على فنكشن شغالة.
--
-- reconciled = true بس للصفوف اللي اتطابقت مع استيراد/PDF فعلاً
-- (reconciliation = 'matched')، وغير كده false. مفيش أي ادعاء تسوية بنكية.
-- =====================================================================

CREATE OR REPLACE FUNCTION api.customer_statement_v3(p_customer uuid, p_from date, p_to date, p_year integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    c record; imp record; openrec record;
    ob numeric := 0; has_open boolean := false; open_date date;
    cutoff date; period_from date;
    nat jsonb := '[]'::jsonb; led jsonb := '[]'::jsonb; uni jsonb := '[]'::jsonb; sorted jsonb := '[]'::jsonb;
    n int := 0; i int; j int; best int; best_score numeric; score numeric; dd int;
    used boolean[] := '{}';
    r jsonb; e jsonb; amt_r numeric; amt_e numeric; dir_r text; dir_e text;
    running numeric := 0; brought numeric := 0; closing numeric := 0;
    v_import_gap numeric := 0; v_under_review boolean := false;
    rows_out jsonb := '[]'::jsonb; debit_total numeric := 0; credit_total numeric := 0;
    ev_date date; ev_source text; ev_rank int; ev_affects boolean;
    acct text; rate numeric; deb_n numeric; cre_n numeric; ndeb numeric; ncre numeric; v_exact boolean; v_round boolean;
BEGIN
    SELECT * INTO c FROM customers WHERE id = p_customer;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF api.rep_scope() IS NOT NULL AND btrim(COALESCE(c.representative, '')) <> api.rep_scope() THEN
        RAISE EXCEPTION 'كشف الحساب ده لعميل مش مسند لك.' USING ERRCODE = '42501',
          detail = jsonb_build_object('code','rep.not_your_customer','values',jsonb_build_object('customer_id',p_customer))::text;
    END IF;
    acct := upper(coalesce(c.account_currency, 'EGP'));

    SELECT * INTO openrec FROM customer_opening_balances WHERE customer_id = p_customer AND opening_date >= make_date(coalesce(p_year, extract(year from current_date)::int),1,1) AND opening_date < make_date(coalesce(p_year, extract(year from current_date)::int)+1,1,1);
    IF FOUND THEN
        has_open := true;
        open_date := openrec.opening_date;
        ob := CASE WHEN lower(coalesce(openrec.balance_type,'debit')) = 'credit' THEN -openrec.amount ELSE openrec.amount END;
        -- his statement carries the opening in EGP: a foreign-currency opening is multiplied by
        -- the rate stored on the row (main.py build_customer_statement opening handling)
        IF upper(coalesce(openrec.currency,'EGP')) <> 'EGP' THEN
            ob := ob * coalesce(nullif(openrec.egp_rate,0), 1);
        END IF;
    END IF;

    -- native movements, exactly as before
    SELECT coalesce(jsonb_agg((x || jsonb_build_object('d', x->>'date')) ORDER BY (x->>'date'), (x->>'sort')::int, coalesce(x->>'reference','')), '[]'::jsonb)
      INTO nat
      FROM (
        SELECT jsonb_build_object('date', to_char(openrec.opening_date,'YYYY-MM-DD'), 'sort', 0, 'kind', 'رصيد افتتاحي',
                   'reference', 'OPEN', 'sortref', 'OPEN-' || p_customer::text,
                   'details', 'الرصيد الافتتاحي المسجل يدويًا', 'debit', greatest(ob,0),
                   'credit', greatest(-ob,0), 'source', 'opening_balance',
                   'entity_type', 'opening', 'entity_id', null::uuid,
                   'natrate', coalesce(nullif(openrec.egp_rate,0),1)) AS x
         WHERE has_open
        UNION ALL
        SELECT jsonb_build_object('date', to_char(i.due_date,'YYYY-MM-DD'), 'sort', 1, 'kind', 'فاتورة مستحقة',
                   'reference', i.invoice_no, 'sortref', i.invoice_no, 'details', 'فاتورة ' || i.invoice_no,
                   'debit', i.amount, 'credit', 0, 'source', 'invoice',
                   'orig', i.original_amount, 'origcur', i.currency,
                   'entity_type', 'invoice', 'entity_id', i.id)
          FROM customer_invoices i WHERE i.customer_id = p_customer
        UNION ALL
        SELECT jsonb_build_object('date', to_char(col.collection_date,'YYYY-MM-DD'), 'sort', 2, 'kind', 'تحصيل',
                   'reference', coalesce(nullif(col.reference_no,''), col.payment_method, 'تحصيل'),
                   'sortref', coalesce(nullif(col.reference_no,''), 'تحصيل #' || col.legacy_id::text),
                   'details', coalesce(col.notes,''), 'debit', 0, 'credit', col.amount, 'source', 'cash',
                   'orig', col.original_amount, 'origcur', col.currency,
                   'weekly', col.source = 'legacy_weekly',
                   'entity_type', 'collection', 'entity_id', col.id)
          FROM collections_posted col WHERE col.customer_id = p_customer
        UNION ALL
        -- Weekly cash recorded before the daily-collection screen existed. The old
        -- statement shows it on its report date unless that same customer has a
        -- daily collection on that date, in which case the daily row is the detail.
        SELECT jsonb_build_object('date', to_char(sn.report_date,'YYYY-MM-DD'), 'sort', 2, 'kind', 'سداد نقدي',
                   'reference', 'أسبوع ' || coalesce(sn.week_no,0)::text,
                   'sortref', 'أسبوع ' || coalesce(sn.week_no,0)::text,
                   'details', 'تحصيل نقدي مسجل في تقرير التحصيل الأسبوعي', 'detail_codes', jsonb_build_array(jsonb_build_object('code','customer_statement.cash_from_weekly','values','{}'::jsonb)),
                   'debit', 0, 'credit', sn.legacy_cash_collected, 'source', 'cash', 'weekly', true,
                   'entity_type', 'cash_weekly', 'entity_id', null::uuid)
          FROM overdue_snapshots sn
         WHERE sn.customer_id = p_customer AND coalesce(sn.legacy_cash_collected,0) > 0
           AND NOT EXISTS (SELECT 1 FROM collections_posted cp
                            WHERE cp.customer_id = sn.customer_id AND cp.collection_date = sn.report_date)
        UNION ALL
        SELECT jsonb_build_object('date', to_char(cw.report_date,'YYYY-MM-DD'), 'sort', 3, 'kind', 'كوبون معتمد',
                   'reference', '', 'sortref', 'أسبوع ' || coalesce(cw.week_no,0)::text,
                   'details', '', 'debit', 0, 'credit', cw.approved_this_week, 'source', 'coupon',
                   'entity_type', 'coupon', 'entity_id', cw.id)
          FROM coupon_weekly cw WHERE cw.customer_id = p_customer AND cw.approved_this_week > 0
      ) s;

    n := jsonb_array_length(nat);
    used := array_fill(false, ARRAY[greatest(n,1)]);

    -- 206: بنختار الاستيراد اللي صفوفه بتحقق رصيده الختامي (أقل فرق)، مش «أحدث استيراد».
    -- ملفات 000.xlsx بترمي صفوف، فالـPDF بيبقى الأدق لما الاتنين موجودين.
    SELECT * INTO imp FROM customer_historical_imports h
     WHERE h.customer_id = p_customer
     ORDER BY abs(coalesce(h.closing_balance,0)
                  - (SELECT coalesce(sum(l.debit - l.credit),0) FROM customer_historical_ledger l
                      WHERE l.customer_id = h.customer_id AND l.source_file = h.source_file)) ASC,
              h.imported_at DESC
     LIMIT 1;
    -- 203: هل صفوف الاستيراد بتحقق رصيده الختامي؟ لو لأ، الرصيد بيفضل على رصيد الـPDF (anchor)
    -- وبيتعلّم «قيد مراجعة الاستيراد» — مش بنجمّع على صفوف ناقصة.
    IF imp.id IS NOT NULL THEN
        v_import_gap := coalesce(imp.closing_balance,0)
            - (SELECT coalesce(sum(l.debit - l.credit),0) FROM customer_historical_ledger l
                WHERE l.customer_id = c.id AND l.source_file = imp.source_file);
        v_under_review := abs(v_import_gap) > 1.00;
    END IF;
    IF FOUND THEN
        cutoff := imp.period_to; period_from := imp.period_from;
        SELECT coalesce(jsonb_agg(x ORDER BY (x->>'d'), (x->>'page')::int NULLS FIRST, (x->>'rowno')::int NULLS FIRST), '[]'::jsonb)
          INTO led
          FROM (
            SELECT jsonb_build_object(
                     'd', coalesce(to_char(coalesce(l.tx_date, imp.period_from),'YYYY-MM-DD'), '0000-01-01'),
                     'dshow', to_char(coalesce(l.tx_date, imp.period_from),'YYYY-MM-DD'),
                     'type', l.tx_type, 'doc', l.document_no, 'debit', l.debit, 'credit', l.credit,
                     'balance', l.balance, 'descr', l.description,
                     'page', l.source_page, 'rowno', l.source_row) AS x
              FROM customer_historical_ledger l
             WHERE l.customer_id = p_customer
               AND l.source_file = imp.source_file
          ) s2;
    END IF;

    -- merge the PDF rows into the native movements, one PDF row to at most one native row
    FOR i IN 0..jsonb_array_length(led)-1 LOOP
        r := led->i;
        IF has_open AND (replace(replace(coalesce(r->>'type',''),' ',''),'ـ','') LIKE '%رصيدافتتاحي%') THEN
            CONTINUE;
        END IF;
        dir_r := CASE WHEN (r->>'debit')::numeric > 0 THEN 'debit'
                      WHEN (r->>'credit')::numeric > 0 THEN 'credit' ELSE 'zero' END;
        best := NULL; best_score := 0;
        FOR j IN 1..n LOOP
            CONTINUE WHEN used[j];
            e := nat->(j-1);
            CONTINUE WHEN e->>'source' = 'opening_balance';
            dir_e := CASE WHEN (e->>'debit')::numeric > 0 THEN 'debit'
                          WHEN (e->>'credit')::numeric > 0 THEN 'credit' ELSE 'zero' END;
            CONTINUE WHEN dir_e <> dir_r OR dir_r = 'zero';
            amt_r := CASE WHEN dir_r = 'debit' THEN (r->>'debit')::numeric ELSE (r->>'credit')::numeric END;
            amt_e := CASE WHEN dir_e = 'debit' THEN (e->>'debit')::numeric ELSE (e->>'credit')::numeric END;
            v_exact := abs(amt_r - amt_e) < 0.02;
            v_round := (dir_r = 'debit' AND (e->>'kind') = 'فاتورة مستحقة'
                        AND abs(amt_r - amt_e) <= 10.0);
            IF NOT v_exact AND NOT v_round THEN
                CONTINUE;
            END IF;
            score := 0;
            IF dir_r = 'debit' AND coalesce(r->>'doc','') <> ''
               AND regexp_replace(coalesce(e->>'reference',''), '[^[:alnum:]]', '', 'g') =
                   regexp_replace(coalesce(r->>'doc',''), '[^[:alnum:]]', '', 'g') THEN
                score := 10;
            ELSIF (e->>'date') = (r->>'d') THEN
                score := 8;
            ELSIF v_round AND left(e->>'date', 7) = left(r->>'d', 7) THEN
                score := 7;
            ELSIF dir_r = 'credit' AND e->>'source' = 'cash' THEN
                dd := abs((e->>'date')::date - (r->>'d')::date);
                IF dd <= 7 THEN score := 6 - dd * 0.1; END IF;
            END IF;
            IF score > best_score THEN best_score := score; best := j; END IF;
        END LOOP;

        deb_n := (r->>'debit')::numeric; cre_n := (r->>'credit')::numeric;
        IF acct <> 'EGP' THEN
            rate := coalesce(nullif(api.fx_rate(acct, (r->>'d')::date),0), 1);
            ndeb := deb_n / rate; ncre := cre_n / rate;
        ELSE
            ndeb := deb_n; ncre := cre_n;
        END IF;

        IF best IS NOT NULL THEN
            used[best] := true;
            e := nat->(best-1);
            uni := uni || jsonb_build_array(jsonb_build_object(
                'date', coalesce(r->>'dshow', r->>'d'), 'd', r->>'d',
                'page', (r->>'page'), 'rowno', (r->>'rowno'),
                'kind', coalesce(nullif(r->>'type',''), e->>'kind', 'حركة تاريخية'),
                'reference', coalesce(nullif(r->>'doc',''), e->>'reference', '—'),
                'sortref', coalesce(nullif(r->>'doc',''), e->>'sortref', e->>'reference', '—'),
                'details', coalesce(nullif(r->>'descr',''), e->>'details', ''),
                'debit', deb_n, 'credit', cre_n, 'ndeb', ndeb, 'ncre', ncre,
                'source', 'matched', 'reconciliation', 'matched', 'affects', true,
                'anchor_balance', (r->>'balance')::numeric,
                'entity_type', coalesce(e->>'entity_type', 'historical_pdf'),
                'entity_id', nullif(e->>'entity_id','')::uuid,
                'reconciled', true));
        ELSE
            uni := uni || jsonb_build_array(jsonb_build_object(
                'date', coalesce(r->>'dshow', r->>'d'), 'd', r->>'d',
                'page', (r->>'page'), 'rowno', (r->>'rowno'),
                'kind', coalesce(nullif(r->>'type',''), 'حركة تاريخية'),
                'reference', coalesce(nullif(r->>'doc',''), '—'),
                'sortref', coalesce(nullif(r->>'doc',''), '—'),
                'details', coalesce(r->>'descr',''),
                'debit', deb_n, 'credit', cre_n, 'ndeb', ndeb, 'ncre', ncre,
                'source', 'historical_pdf', 'reconciliation', 'pdf_only', 'affects', true,
                'anchor_balance', (r->>'balance')::numeric,
                'entity_type', 'historical_pdf', 'entity_id', null::uuid, 'reconciled', false));
        END IF;
    END LOOP;

    -- native rows the PDF did not match
    FOR j IN 1..n LOOP
        CONTINUE WHEN used[j];
        e := nat->(j-1);
        IF cutoff IS NOT NULL AND (e->>'date') <= to_char(cutoff,'YYYY-MM-DD')
           AND (coalesce((e->>'weekly')::boolean,false) OR e->>'source' = 'coupon') THEN
            CONTINUE;  -- weekly aggregates of cash the PDF already lists in detail
        END IF;
        deb_n := (e->>'debit')::numeric; cre_n := (e->>'credit')::numeric;
        IF acct <> 'EGP' THEN
            IF (e->>'source') = 'opening_balance' AND (e->>'natrate') IS NOT NULL THEN
                ndeb := deb_n / (e->>'natrate')::numeric; ncre := cre_n / (e->>'natrate')::numeric;
            ELSIF upper(coalesce(e->>'origcur','')) = acct AND (e->>'orig') IS NOT NULL THEN
                ndeb := CASE WHEN deb_n <> 0 THEN (e->>'orig')::numeric ELSE 0 END;
                ncre := CASE WHEN cre_n <> 0 THEN (e->>'orig')::numeric ELSE 0 END;
            ELSE
                rate := coalesce(nullif(api.fx_rate(acct, (e->>'d')::date),0), 1);
                ndeb := deb_n / rate; ncre := cre_n / rate;
            END IF;
        ELSE
            ndeb := deb_n; ncre := cre_n;
        END IF;
        ev_affects := (e->>'source') = 'opening_balance'
                      OR cutoff IS NULL
                      OR (e->>'date') > to_char(cutoff,'YYYY-MM-DD');
        uni := uni || jsonb_build_array(jsonb_build_object(
            'date', e->>'date', 'd', e->>'d',
            'kind', e->>'kind',
            'reference', e->>'reference',
            'sortref', coalesce(e->>'sortref', e->>'reference'),
            'details', e->>'details',
            'debit', deb_n, 'credit', cre_n, 'ndeb', ndeb, 'ncre', ncre,
            'source', CASE WHEN e->>'source' = 'opening_balance' THEN 'opening_balance' ELSE 'program' END,
            'reconciliation', 'program_only', 'affects', ev_affects,
            'entity_type', coalesce(e->>'entity_type',''),
            'entity_id', e->'entity_id',
            'reconciled', false));
    END LOOP;

    SELECT coalesce(jsonb_agg(x ORDER BY (x->>'d'),
                CASE WHEN x->>'source' = 'opening_balance' THEN 0
                     WHEN x->>'source' IN ('historical_pdf','matched') THEN 1 ELSE 2 END,
                coalesce(x->>'sortref', x->>'reference','') COLLATE "C",
                coalesce((x->>'page')::int, 0), coalesce((x->>'rowno')::int, 0)), '[]'::jsonb)
      INTO sorted FROM jsonb_array_elements(uni) x;

    -- running balance: the PDF's own balance anchors its period
    FOR i IN 0..jsonb_array_length(sorted)-1 LOOP
        e := sorted->i;
        ev_source := e->>'source';
        -- his statement is period-scoped: a movement dated before p_from is not part of
        -- it and must not move its running balance
        IF p_from IS NOT NULL AND (e->>'d') < to_char(p_from,'YYYY-MM-DD')
           AND ev_source <> 'opening_balance' THEN
            CONTINUE;
        END IF;
        IF ev_source = 'opening_balance' THEN
            running := (e->>'ndeb')::numeric - (e->>'ncre')::numeric;
        ELSIF has_open AND (e->>'d') >= to_char(open_date,'YYYY-MM-DD') AND ev_source = 'program' THEN
            IF (e->>'affects')::boolean THEN running := running + (e->>'ndeb')::numeric - (e->>'ncre')::numeric; END IF;
        ELSIF ev_source IN ('historical_pdf','matched') THEN
            IF acct <> 'EGP' THEN
                -- his foreign-currency statements accumulate in the account currency
                running := running + (e->>'ndeb')::numeric - (e->>'ncre')::numeric;
            ELSIF v_under_review THEN
                -- استيراد مش متطابق: رصيد الصف من الـPDF (مش بنجمّع على صفوف ناقصة)
                running := (e->>'anchor_balance')::numeric;
            ELSE
                -- 203: الصفوف المستوردة تتجمّع زي أي صف
                running := running + (e->>'ndeb')::numeric - (e->>'ncre')::numeric;
            END IF;
        ELSIF (e->>'affects')::boolean THEN
            running := running + (e->>'ndeb')::numeric - (e->>'ncre')::numeric;
        END IF;
        e := e || jsonb_build_object('running', running,
                          'entity_type', coalesce(e->>'entity_type',''),
                          'entity_id', e->'entity_id',
                          'reconciled', coalesce((e->>'reconciled')::boolean, false));
        IF p_from IS NOT NULL AND (e->>'d') < to_char(p_from,'YYYY-MM-DD') THEN
            brought := running;
        ELSE
            IF p_to IS NULL OR (e->>'d') <= to_char(p_to,'YYYY-MM-DD') THEN
                rows_out := rows_out || jsonb_build_array(e);
                IF (e->>'affects')::boolean THEN
                    -- 203: صف الرصيد الافتتاحي اللي جوه الفترة بيتحسب في الإجمالي
                    debit_total := debit_total + (e->>'debit')::numeric;
                    credit_total := credit_total + (e->>'credit')::numeric;
                END IF;
                closing := running;
            END IF;
        END IF;
    END LOOP;
    IF jsonb_array_length(rows_out) = 0 THEN closing := brought; END IF;

    RETURN jsonb_build_object(
        'customer', jsonb_build_object('id', c.id, 'name', c.name, 'representative', c.representative,
                                       'account_currency', c.account_currency),
        'from', p_from, 'to', p_to,
        'brought_forward', brought, 'rows', rows_out,
        'debit_total', debit_total, 'credit_total', credit_total,
        'closing', closing,
        'closing_currency', acct,
        'ledger_currency', 'EGP',
        'historical', jsonb_build_object(
            'imported', imp.id IS NOT NULL,
            'period_from', imp.period_from, 'period_to', imp.period_to,
            'pdf_closing_balance', imp.closing_balance,
            'import_gap', case when imp.id is null then null else v_import_gap end),
        'closing_status', case when v_under_review then 'under_review' else 'ok' end,
        'closing_note', case when v_under_review
                             then 'الرصيد الختامي قيد مراجعة الاستيراد — صفوف الملف المستورد مش بتحقق رصيده الختامي'
                             else null end,
        'ledger_balance', (select coalesce(sum(l.debit - l.credit),0)
        from journal_entry_lines l
        join journal_entries e on e.id = l.entry_id and e.reversed_entry_id is null
        join chart_of_accounts a on a.id = l.account_id
       where l.tenant_id = c.tenant_id and a.code like '1120%' and l.entity_type = 'customer' and l.entity_id = c.id),
        'printed_at', to_char(now() AT TIME ZONE 'Africa/Cairo', 'DD/MM/YYYY HH24:MI'));
END $function$;


grant execute on function api.customer_statement_v3(uuid, date, date, integer) to authenticated;
