-- 015. Supabase only. Confirm the Express runtime is the table owner first.
-- A single DO statement is atomic, including its postconditions.
DO $hardening$
DECLARE
  target regclass;
  client_role text;
BEGIN
  IF to_regrole('anon') IS NULL AND to_regrole('authenticated') IS NULL
     AND to_regrole('service_role') IS NULL THEN
    RAISE NOTICE 'No Supabase roles. Skipping hosted permission changes.';
    RETURN;
  END IF;
  IF current_user <> 'postgres' OR to_regrole('anon') IS NULL
     OR to_regrole('authenticated') IS NULL OR to_regrole('service_role') IS NULL THEN
    RAISE EXCEPTION 'Unexpected role setup. Review the permission preflight.';
  END IF;
  PERFORM set_config('lock_timeout','5s',true);
  FOREACH target IN ARRAY ARRAY['public.users'::regclass,
    'public.auth_login_attempts'::regclass,'public.auth_revoked_tokens'::regclass,
    'public.auth_session_versions'::regclass] LOOP
    IF NOT EXISTS (SELECT FROM pg_class WHERE oid=target AND relkind='r'
      AND relowner=current_user::regrole AND NOT relforcerowsecurity)
      OR EXISTS (SELECT FROM pg_policy WHERE polrelid=target) THEN
      RAISE EXCEPTION 'Unexpected owner, forced RLS or policy on %',target;
    END IF;
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %s FROM anon, authenticated',target);
    IF target <> 'public.users'::regclass THEN
      EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY',target);
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=target) THEN
      RAISE EXCEPTION 'Expected RLS on %',target;
    END IF;
    FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_table_privilege(client_role,target,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR has_any_column_privilege(client_role,target,'SELECT,INSERT,UPDATE,REFERENCES')
        OR (current_setting('server_version_num')::int >= 170000
            AND has_table_privilege(client_role,target,'MAINTAIN')) THEN
        RAISE EXCEPTION 'Residual client access on %',target;
      END IF;
    END LOOP;
  END LOOP;
END
$hardening$;
