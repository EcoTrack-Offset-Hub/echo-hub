-- Shared across Express replicas; stores digests, never access tokens or raw IPs.
CREATE TABLE IF NOT EXISTS auth_session_versions (
  user_id text PRIMARY KEY, version bigint NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS auth_revoked_tokens (
  token_digest text PRIMARY KEY, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_revoked_expiry_idx ON auth_revoked_tokens(expires_at);
CREATE TABLE IF NOT EXISTS auth_login_attempts (
  key text PRIMARY KEY, total_hits integer NOT NULL CHECK(total_hits>=0), reset_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_attempts_expiry_idx ON auth_login_attempts(reset_at);
-- A reset, reassignment or identity change invalidates prior access immediately.
CREATE OR REPLACE FUNCTION eco_invalidate_user_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO auth_session_versions(user_id,version) VALUES(OLD.id,1)
  ON CONFLICT(user_id) DO UPDATE SET version=auth_session_versions.version+1;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS user_sessions_changed ON users;
CREATE TRIGGER user_sessions_changed AFTER UPDATE OF password_hash,email,role,company_id ON users
FOR EACH ROW WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash OR OLD.email IS DISTINCT FROM NEW.email OR OLD.role IS DISTINCT FROM NEW.role OR OLD.company_id IS DISTINCT FROM NEW.company_id)
EXECUTE FUNCTION eco_invalidate_user_sessions();
