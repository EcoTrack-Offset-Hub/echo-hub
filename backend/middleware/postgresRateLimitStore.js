const crypto = require('node:crypto');
// Atomic UPSERT serializes increments across processes; expiry uses the DB clock.
class PostgresRateLimitStore {
  constructor(getDb) { this.getDb = getDb; this.localKeys = false; this.prefix = 'login:'; this.lastCleanup = 0; }
  init({ windowMs }) { this.windowMs = windowMs; }
  key(raw) { return crypto.createHash('sha256').update(this.prefix + raw).digest('hex'); }
  async increment(raw) {
    const db = await this.getDb();
    const { rows } = await db.query(`INSERT INTO auth_login_attempts(key,total_hits,reset_at)
      VALUES($1,1,clock_timestamp()+$2*interval '1 millisecond')
      ON CONFLICT(key) DO UPDATE SET
        total_hits=CASE WHEN auth_login_attempts.reset_at<=clock_timestamp() THEN 1 ELSE auth_login_attempts.total_hits+1 END,
        reset_at=CASE WHEN auth_login_attempts.reset_at<=clock_timestamp() THEN clock_timestamp()+$2*interval '1 millisecond' ELSE auth_login_attempts.reset_at END
      RETURNING total_hits,reset_at`, [this.key(raw), this.windowMs]);
    // Clean expired keys on the next request after each window, not every hit.
    if (Date.now()-this.lastCleanup>=this.windowMs) {
      await db.query('DELETE FROM auth_login_attempts WHERE reset_at<=now()');
      this.lastCleanup=Date.now();
    }
    return { totalHits: rows[0].total_hits, resetTime: new Date(rows[0].reset_at) };
  }
  async decrement(raw) {
    await (await this.getDb()).query('UPDATE auth_login_attempts SET total_hits=greatest(0,total_hits-1) WHERE key=$1 AND reset_at>now()', [this.key(raw)]);
  }
  async resetKey(raw) { await (await this.getDb()).query('DELETE FROM auth_login_attempts WHERE key=$1', [this.key(raw)]); }
}
module.exports = { PostgresRateLimitStore };
