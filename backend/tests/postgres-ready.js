const { Client } = require('pg');
// Retry only a read-only startup probe. Never retry purchase transactions here.
async function waitForPostgres(config, { ClientClass = Client, timeoutMs = 60000, delayMs = 250 } = {}) {
  const deadline = Date.now()+timeoutMs;
  while (true) {
    const client = new ClientClass({...config,connectionTimeoutMillis:2000});
    try {
      await client.connect();
      await client.query('SELECT 1');
      return;
    } catch (error) {
      if (!['ECONNRESET','ECONNREFUSED','57P03','57P01'].includes(error.code)) throw error;
      if (Date.now()>=deadline) throw new Error('Disposable PostgreSQL TCP startup timed out ('+error.code+').');
    } finally { await client.end().catch(()=>{}); }
    await new Promise(resolve=>setTimeout(resolve,delayMs));
  }
}
module.exports={waitForPostgres};
