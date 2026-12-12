const assert=require('node:assert/strict');
const {waitForPostgres}=require('./postgres-ready');
(async()=>{
  let attempts=0,closed=0,reads=0;
  class Startup {
    async connect(){attempts++;if(attempts<=2)throw Object.assign(new Error('initializing'),{code:attempts===1?'ECONNRESET':'ECONNREFUSED'});}
    async query(sql){assert.equal(sql,'SELECT 1');reads++;}
    async end(){closed++;}
  }
  await waitForPostgres({}, {ClientClass:Startup,delayMs:1});
  assert.equal(attempts,3);assert.equal(closed,3);assert.equal(reads,1);
  class Rejected {async connect(){throw Object.assign(new Error('Bad credentials'),{code:'28P01'});} async end(){closed++;}}
  await assert.rejects(waitForPostgres({}, {ClientClass:Rejected,delayMs:1}),{code:'28P01'});
  class Unavailable {async connect(){throw Object.assign(new Error('Not ready'),{code:'ECONNREFUSED'});}async end(){}}
  await assert.rejects(waitForPostgres({}, {ClientClass:Unavailable,timeoutMs:0,delayMs:1}),/startup timed out/);
  console.log('PASS: startup reset/refusal retries use read-only probes, close connections, respect timeout and reject invalid credentials.');
})().catch(error=>{console.error(error);process.exitCode=1;});
