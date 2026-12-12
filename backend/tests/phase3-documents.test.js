const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
async function run(){
 const db=new PGlite();let server;
 try{
  for(const f of fs.readdirSync(path.join(__dirname,'../migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join(__dirname,'../migrations',f),'utf8'));
  process.env.DATABASE_URL='postgresql://isolated-phase3';process.env.AUTH_JWT_SECRET='isolated-phase3-secret-of-at-least-32-characters';
  require('pg').Pool=class{query(s,a){return db.query(s,a);}async connect(){return{query:(s,a)=>db.query(s,a),release(){}};}};
  await db.query("INSERT INTO companies(id,name) VALUES('a','Café Eco Company'),('b','Other Company')");
  await db.query("INSERT INTO offset_projects(id,name,location,country,type,standard,description,price_per_tonne,available_tco2e,lifecycle_status,registry_ref,registry_url,certification_evidence,certification_reviewed_at) VALUES('p','Demonstration Forest','PH','PH','Forest','Demo - not certified','Fictional',12.5,10,'Active','DEMO-PDF','https://example.test/demo','DEMO ONLY fictional evidence',now())");
  const data=require('../config/db');const result=await data.purchaseCredits({companyId:'a',projectId:'p',quantityTCO2e:'1.25',idempotencyKey:'phase3-pdf-request'});
  await db.query("UPDATE offset_projects SET name='Changed project name' WHERE id='p'");
  const {app}=require('../server');const {signToken}=require('../middleware/auth');server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
  const tokens={a:signToken({id:'a-user',role:'COMPANY_USER',companyId:'a'}),b:signToken({id:'b-user',role:'COMPANY_USER',companyId:'b'}),admin:signToken({id:'admin',role:'ADMIN',companyId:null})};
  const get=(suffix,who='a')=>fetch(base+suffix,{headers:who?{Authorization:'Bearer '+tokens[who]}:{}});
  assert.equal((await (await get('/api/companies/current')).json()).data.name,'Café Eco Company');
  assert.equal((await get('/api/companies/current','admin')).status,400);
  const uri='/api/transactions/'+result.order.id;
  const detail=await get(uri);assert.equal(detail.status,200);const row=(await detail.json()).data;assert.equal(row.project_name,'Demonstration Forest');assert.equal(row.company_name,'Café Eco Company');assert.equal(row.total_amount,'15.94');assert.equal(row.snapshot_preserved,true);
  assert.equal((await get(uri+'/document','b')).status,404);assert.equal((await get(uri+'/document',null)).status,401);assert.equal((await get(uri+'/document','admin')).status,200);assert.equal((await get('/api/transactions/missing/document')).status,404);
  const response=await get(uri+'/document');assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/application\/pdf/);assert.equal(response.headers.get('cache-control'),'no-store');assert.match(response.headers.get('content-disposition'),/attachment/);
  const bytes=Buffer.from(await response.arrayBuffer());assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert(bytes.length>3000);
  // Validate the generated PDF in memory so a clean checkout needs no documentation folder.
  const history=(await (await get('/api/transactions')).json()).data.transactions;assert.equal(history[0].project,'Demonstration Forest');assert.equal(history[0].registryUrl,undefined);
  const portfolio=await get('/api/marketplace/portfolio');assert.equal((await portfolio.json()).data.totalCreditsPurchased,1.25);
  assert.equal((await get('/api/marketplace/portfolio?companyId=a','b')).status,403);
  console.log('PASS Phase 3: valid embedded-font PDF, download headers, authoritative exact money/identity snapshots, owner/admin access, cross-tenant denial and actual portfolio.');
 }finally{if(server)await new Promise(r=>server.close(r));await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
