CREATE TABLE public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  preferences JSONB NOT NULL DEFAULT '{"critical":true,"elevated":true,"daily":false,"sound":false}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id TEXT NOT NULL CHECK (length(transaction_id) BETWEEN 1 AND 100),
  transaction_amount NUMERIC(14, 2) NOT NULL CHECK (transaction_amount > 0),
  transaction_type TEXT NOT NULL,
  sender TEXT NOT NULL,
  receiver TEXT NOT NULL,
  transaction_timestamp TIMESTAMPTZ NOT NULL,
  transaction_location TEXT NOT NULL,
  fraud_probability NUMERIC(5, 2) NOT NULL CHECK (fraud_probability BETWEEN 0 AND 100),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('Low', 'Medium', 'High')),
  transaction_status TEXT NOT NULL CHECK (transaction_status IN ('Legitimate', 'Suspicious', 'Fraudulent')),
  analysis_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, transaction_id)
);

CREATE TABLE public.fraud_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  alert_title TEXT NOT NULL,
  alert_description TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High')),
  alert_status TEXT NOT NULL DEFAULT 'Needs review'
    CHECK (alert_status IN ('Needs review', 'Investigating', 'Acknowledged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ,
  UNIQUE (user_id, transaction_id)
);

CREATE TABLE public.analysis_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  analysis_input JSONB NOT NULL,
  analysis_output JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket_name TEXT NOT NULL DEFAULT 'fraudshield-files'
    CHECK (bucket_name = 'fraudshield-files'),
  object_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0),
  purpose TEXT NOT NULL CHECK (purpose IN ('transaction-report', 'analysis-report', 'dataset', 'profile-image')),
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, object_key)
);

CREATE TABLE public.fraudshield_demo_config (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  medium_amount NUMERIC(14, 2) NOT NULL DEFAULT 2000,
  elevated_amount NUMERIC(14, 2) NOT NULL DEFAULT 5000,
  high_amount NUMERIC(14, 2) NOT NULL DEFAULT 10000,
  medium_amount_points INTEGER NOT NULL DEFAULT 15 CHECK (medium_amount_points BETWEEN 0 AND 100),
  elevated_amount_points INTEGER NOT NULL DEFAULT 28 CHECK (elevated_amount_points BETWEEN 0 AND 100),
  high_amount_points INTEGER NOT NULL DEFAULT 42 CHECK (high_amount_points BETWEEN 0 AND 100),
  wire_transfer_points INTEGER NOT NULL DEFAULT 12 CHECK (wire_transfer_points BETWEEN 0 AND 100),
  unknown_recipient_points INTEGER NOT NULL DEFAULT 28 CHECK (unknown_recipient_points BETWEEN 0 AND 100),
  location_points INTEGER NOT NULL DEFAULT 30 CHECK (location_points BETWEEN 0 AND 100),
  suspicious_location_terms TEXT[] NOT NULL DEFAULT ARRAY['lagos', 'bucharest', 'nigeria'],
  medium_risk_threshold INTEGER NOT NULL DEFAULT 35 CHECK (medium_risk_threshold BETWEEN 1 AND 99),
  high_risk_threshold INTEGER NOT NULL DEFAULT 65 CHECK (high_risk_threshold BETWEEN 1 AND 100),
  high_status_threshold INTEGER NOT NULL DEFAULT 75 CHECK (high_status_threshold BETWEEN 1 AND 100)
);

INSERT INTO public.fraudshield_demo_config (id)
VALUES (TRUE);

CREATE INDEX transactions_user_created_idx
  ON public.transactions (user_id, created_at DESC, id DESC);
CREATE INDEX transactions_user_timestamp_idx
  ON public.transactions (user_id, transaction_timestamp DESC);
CREATE INDEX transactions_user_status_idx
  ON public.transactions (user_id, transaction_status, created_at DESC);
CREATE INDEX fraud_alerts_user_created_idx
  ON public.fraud_alerts (user_id, created_at DESC, id DESC);
CREATE INDEX fraud_alerts_user_status_idx
  ON public.fraud_alerts (user_id, alert_status, severity);
CREATE INDEX analysis_history_user_transaction_idx
  ON public.analysis_history (user_id, transaction_id, created_at DESC);
CREATE INDEX user_files_user_created_idx
  ON public.user_files (user_id, created_at DESC);

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraud_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraudshield_demo_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_profiles_select_own ON public.user_profiles
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY user_profiles_insert_own ON public.user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY user_profiles_update_own ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY transactions_select_own ON public.transactions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY fraud_alerts_select_own ON public.fraud_alerts
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY fraud_alerts_update_own ON public.fraud_alerts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY analysis_history_select_own ON public.analysis_history
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY user_files_select_own ON public.user_files
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY user_files_insert_own ON public.user_files
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY user_files_delete_own ON public.user_files
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

GRANT USAGE ON SCHEMA public TO authenticated;
REVOKE ALL ON public.user_profiles, public.transactions, public.fraud_alerts,
  public.analysis_history, public.user_files, public.fraudshield_demo_config
  FROM anon, authenticated;

GRANT SELECT ON public.user_profiles TO authenticated;
GRANT INSERT (user_id, full_name, preferences) ON public.user_profiles TO authenticated;
GRANT UPDATE (full_name, preferences) ON public.user_profiles TO authenticated;
GRANT SELECT ON public.transactions, public.analysis_history TO authenticated;
GRANT SELECT ON public.fraud_alerts TO authenticated;
GRANT UPDATE (alert_status) ON public.fraud_alerts TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_files TO authenticated;

CREATE OR REPLACE FUNCTION public.set_user_profile_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_user_profile_updated_at();

CREATE OR REPLACE FUNCTION public.set_fraud_alert_acknowledged_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.alert_status = 'Acknowledged' THEN
    IF OLD.alert_status IS DISTINCT FROM 'Acknowledged' THEN
      NEW.acknowledged_at := now();
    ELSE
      NEW.acknowledged_at := OLD.acknowledged_at;
    END IF;
  ELSE
    NEW.acknowledged_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER fraud_alert_acknowledged_at
  BEFORE UPDATE OF alert_status ON public.fraud_alerts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_fraud_alert_acknowledged_at();

CREATE OR REPLACE FUNCTION public.save_fraud_analysis(
  p_transaction_id TEXT,
  p_transaction_amount NUMERIC,
  p_transaction_type TEXT,
  p_sender TEXT,
  p_receiver TEXT,
  p_transaction_timestamp TIMESTAMPTZ,
  p_transaction_location TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_rules public.fraudshield_demo_config%ROWTYPE;
  v_score INTEGER := 5;
  v_risk TEXT;
  v_status TEXT;
  v_indicators TEXT[] := ARRAY[]::TEXT[];
  v_explanation TEXT;
  v_analysis_time TIMESTAMPTZ := now();
  v_transaction_id UUID;
  v_result JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;
  IF p_transaction_id IS NULL OR length(btrim(p_transaction_id)) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Transaction ID must be between 1 and 100 characters' USING ERRCODE = '22023';
  END IF;
  IF p_transaction_amount IS NULL OR p_transaction_amount <= 0 OR p_transaction_amount > 1000000000 THEN
    RAISE EXCEPTION 'Transaction amount is outside the accepted range' USING ERRCODE = '22023';
  END IF;
  IF p_transaction_type NOT IN (
    'Online payment', 'Card payment', 'Bank transfer', 'Wire transfer',
    'International transfer', 'Cash withdrawal'
  ) THEN
    RAISE EXCEPTION 'Unsupported transaction type' USING ERRCODE = '22023';
  END IF;
  IF p_sender IS NULL OR length(btrim(p_sender)) NOT BETWEEN 1 AND 200
    OR p_receiver IS NULL OR length(btrim(p_receiver)) NOT BETWEEN 1 AND 200
    OR p_transaction_location IS NULL OR length(btrim(p_transaction_location)) NOT BETWEEN 1 AND 200
    OR p_transaction_timestamp IS NULL THEN
    RAISE EXCEPTION 'Sender, receiver, location, and timestamp are required' USING ERRCODE = '22023';
  END IF;
  IF p_transaction_timestamp > now() + interval '1 day' THEN
    RAISE EXCEPTION 'Transaction timestamp is too far in the future' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO STRICT v_rules FROM public.fraudshield_demo_config WHERE id = TRUE;

  IF p_transaction_amount >= v_rules.high_amount THEN
    v_score := v_score + v_rules.high_amount_points;
    v_indicators := array_append(v_indicators, 'Amount is unusually high for this demo rule set');
  ELSIF p_transaction_amount >= v_rules.elevated_amount THEN
    v_score := v_score + v_rules.elevated_amount_points;
    v_indicators := array_append(v_indicators, 'Amount is elevated for this demo rule set');
  ELSIF p_transaction_amount >= v_rules.medium_amount THEN
    v_score := v_score + v_rules.medium_amount_points;
    v_indicators := array_append(v_indicators, 'Amount is above the demo baseline');
  END IF;

  IF p_transaction_type = 'Wire transfer' THEN
    v_score := v_score + v_rules.wire_transfer_points;
    v_indicators := array_append(v_indicators, 'Wire transfer type adds a review signal');
  END IF;

  IF p_receiver ~* '(unknown|unverified|new)' THEN
    v_score := v_score + v_rules.unknown_recipient_points;
    v_indicators := array_append(v_indicators, 'Recipient appears new or unverified');
  END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(v_rules.suspicious_location_terms) AS term
    WHERE p_transaction_location ILIKE '%' || term || '%'
  ) THEN
    v_score := v_score + v_rules.location_points;
    v_indicators := array_append(v_indicators, 'Location matches a configured demo review term');
  END IF;

  v_score := LEAST(v_score, 98);
  v_risk := CASE
    WHEN v_score >= v_rules.high_risk_threshold THEN 'High'
    WHEN v_score >= v_rules.medium_risk_threshold THEN 'Medium'
    ELSE 'Low'
  END;
  v_status := CASE
    WHEN v_score >= v_rules.high_status_threshold THEN 'Fraudulent'
    WHEN v_score >= v_rules.medium_risk_threshold THEN 'Suspicious'
    ELSE 'Legitimate'
  END;

  IF cardinality(v_indicators) = 0 THEN
    v_indicators := ARRAY['No configured demo risk indicators matched'];
  END IF;
  v_explanation := 'Demo heuristic assessment based on configured amount, transfer type, recipient, and location rules. This is not a verified fraud finding.';
  v_result := jsonb_build_object(
    'transaction_id', btrim(p_transaction_id),
    'fraud_probability', v_score,
    'risk_level', v_risk,
    'transaction_status', v_status,
    'suspicious_indicators', to_jsonb(v_indicators),
    'explanation', v_explanation,
    'analysis_timestamp', v_analysis_time
  );

  INSERT INTO public.transactions (
    user_id, transaction_id, transaction_amount, transaction_type, sender, receiver,
    transaction_timestamp, transaction_location, fraud_probability, risk_level,
    transaction_status, analysis_result
  ) VALUES (
    v_user_id, btrim(p_transaction_id), p_transaction_amount, p_transaction_type,
    btrim(p_sender), btrim(p_receiver), p_transaction_timestamp,
    btrim(p_transaction_location), v_score, v_risk, v_status, v_result
  ) RETURNING id INTO v_transaction_id;

  v_result := v_result || jsonb_build_object('id', v_transaction_id);

  INSERT INTO public.analysis_history (user_id, transaction_id, analysis_input, analysis_output)
  VALUES (
    v_user_id,
    v_transaction_id,
    jsonb_build_object(
      'transaction_id', btrim(p_transaction_id),
      'transaction_amount', p_transaction_amount,
      'transaction_type', p_transaction_type,
      'sender', btrim(p_sender),
      'receiver', btrim(p_receiver),
      'transaction_timestamp', p_transaction_timestamp,
      'transaction_location', btrim(p_transaction_location)
    ),
    v_result
  );

  IF v_score >= v_rules.medium_risk_threshold THEN
    INSERT INTO public.fraud_alerts (
      user_id, transaction_id, alert_title, alert_description, severity
    ) VALUES (
      v_user_id,
      v_transaction_id,
      CASE WHEN v_risk = 'High' THEN 'High-risk transaction detected' ELSE 'Transaction requires review' END,
      v_explanation || ' Signals: ' || array_to_string(v_indicators, '; '),
      v_risk
    );
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_fraud_analysis(TEXT, NUMERIC, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_fraud_analysis(TEXT, NUMERIC, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_fraudshield_analytics(p_days INTEGER DEFAULT 7)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_days INTEGER := LEAST(GREATEST(COALESCE(p_days, 7), 1), 90);
  v_totals JSONB;
  v_trend JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT jsonb_build_object(
    'total_transactions', count(*),
    'suspicious_transactions', count(*) FILTER (WHERE transaction_status = 'Suspicious'),
    'fraudulent_transactions', count(*) FILTER (WHERE transaction_status = 'Fraudulent'),
    'legitimate_transactions', count(*) FILTER (WHERE transaction_status = 'Legitimate'),
    'flagged_transactions', count(*) FILTER (WHERE transaction_status <> 'Legitimate'),
    'potential_loss_flagged', COALESCE(sum(transaction_amount) FILTER (WHERE transaction_status <> 'Legitimate'), 0),
    'fraud_detection_accuracy', NULL
  ) INTO v_totals
  FROM public.transactions
  WHERE user_id = v_user_id;

  WITH buckets AS (
    SELECT generate_series(
      date_trunc('day', now()) - ((v_days - 1) * interval '1 day'),
      date_trunc('day', now()),
      interval '1 day'
    ) AS bucket
  ),
  daily AS (
    SELECT date_trunc('day', transaction_timestamp) AS bucket,
      count(*) AS transaction_count,
      count(*) FILTER (WHERE transaction_status <> 'Legitimate') AS flagged_count
    FROM public.transactions
    WHERE user_id = v_user_id
      AND transaction_timestamp >= date_trunc('day', now()) - ((v_days - 1) * interval '1 day')
      AND transaction_timestamp < date_trunc('day', now()) + interval '1 day'
    GROUP BY 1
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'day', to_char(buckets.bucket, 'Mon DD'),
    'transactions', COALESCE(daily.transaction_count, 0),
    'flagged', COALESCE(daily.flagged_count, 0)
  ) ORDER BY buckets.bucket), '[]'::jsonb)
  INTO v_trend
  FROM buckets
  LEFT JOIN daily USING (bucket);

  RETURN v_totals || jsonb_build_object('trend', v_trend, 'range_days', v_days);
END;
$$;

REVOKE ALL ON FUNCTION public.get_fraudshield_analytics(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_fraudshield_analytics(INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.publish_fraud_alert_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  PERFORM realtime.publish(
    'user:' || NEW.user_id::text,
    'fraud_alert_changed',
    jsonb_build_object(
      'id', NEW.id,
      'transaction_id', NEW.transaction_id,
      'severity', NEW.severity,
      'alert_status', NEW.alert_status,
      'created_at', NEW.created_at
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER fraud_alert_realtime_insert
  AFTER INSERT ON public.fraud_alerts
  FOR EACH ROW
  EXECUTE FUNCTION public.publish_fraud_alert_event();
CREATE TRIGGER fraud_alert_realtime_update
  AFTER UPDATE OF alert_status ON public.fraud_alerts
  FOR EACH ROW
  WHEN (OLD.alert_status IS DISTINCT FROM NEW.alert_status)
  EXECUTE FUNCTION public.publish_fraud_alert_event();

INSERT INTO realtime.channels (pattern, description, enabled)
VALUES ('user:%', 'Private FraudShield user alert updates', TRUE)
ON CONFLICT (pattern) DO UPDATE
SET description = EXCLUDED.description, enabled = EXCLUDED.enabled;

ALTER TABLE realtime.channels ENABLE ROW LEVEL SECURITY;
CREATE POLICY fraudshield_user_channel_select ON realtime.channels
  FOR SELECT TO authenticated
  USING (
    pattern = 'user:%'
    AND realtime.channel_name() = 'user:' || (SELECT auth.uid())::text
  );

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY fraudshield_files_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket = 'fraudshield-files'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(key))[1] = (SELECT auth.jwt() ->> 'sub')
  );
CREATE POLICY fraudshield_files_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket = 'fraudshield-files'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(key))[1] = (SELECT auth.jwt() ->> 'sub')
  );
CREATE POLICY fraudshield_files_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket = 'fraudshield-files'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(key))[1] = (SELECT auth.jwt() ->> 'sub')
  )
  WITH CHECK (
    bucket = 'fraudshield-files'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(key))[1] = (SELECT auth.jwt() ->> 'sub')
  );
CREATE POLICY fraudshield_files_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket = 'fraudshield-files'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(key))[1] = (SELECT auth.jwt() ->> 'sub')
  );