const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { BeforeAll, AfterAll, Before, Given, When, Then, setDefaultTimeout } = require('@cucumber/cucumber');
const { emissionsThreshold } = require('../../../services/emissionsThreshold');
const { decimal } = require('../../../services/precision');
setDefaultTimeout(30000);
let db,server,base,token;
BeforeAll(async()=>{
  process.env.DATABASE_URL='postgresql://isolated-bdd-fixture';
  process.env.AUTH_JWT_SECRET='isolated-bdd-secret-of-at-least-32-characters';
  db = new PGlite();
  for(const filename of fs.readdirSync(path.join(__dirname,'../../../migrations')).filter(f=>f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(__dirname,'../../../migrations',filename),'utf8'));
  }
  require('pg').Pool = class {
    query(sql,args){ return db.query(sql,args); }
    async connect(){return {query:(sql,args)=>db.query(sql,args),release(){}};}
  };
  const {app}=require('../../../server');
  const {signToken}=require('../../../middleware/auth');
  await db.query("INSERT INTO companies(id,name) VALUES('bdd-a','BDD Company A'),('bdd-b','BDD Company B')");
  token=signToken({id:'bdd-user',role:'COMPANY_USER',companyId:'bdd-a'});
  server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  base='http://127.0.0.1:'+server.address().port;
});
AfterAll(async()=>{if(server)await new Promise(resolve=>server.close(resolve));if(db)await db.close();});
Before(function(){this.token=token;});
Given('an active illustrative electricity factor of {string}',async function(factor){
  await db.query("INSERT INTO emission_factor_versions(category,factor,unit,methodology,standard,default_scope,source_reference,assumptions) SELECT 'Purchased Electricity',$1,'kg CO2e/kWh','Synthetic BDD method','Test only','Scope 2','BDD illustrative source','Synthetic acceptance fixture' WHERE NOT EXISTS(SELECT 1 FROM emission_factor_versions WHERE category='Purchased Electricity' AND active)",[factor]);
});
When('the company records {string} {string} for {string}',async function(quantity,unit,month){
  this.input={category:'Purchased Electricity',consumption:quantity,unit,facility:'BDD HQ',reportingPeriod:month};
  const response=await fetch(base+'/api/emissions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.token},body:JSON.stringify(this.input)});
  assert.equal(response.status,201);this.saved=(await response.json()).data;
});
Then('the saved calculation is {string} kilograms and {string} tonnes',function(kg,tonnes){
  assert(decimal(this.saved.calculation.resultKgExact).eq(kg));
  assert(decimal(this.saved.calculation.resultTonnesExact).eq(tonnes));
});
Then('its input, factor, formula, source, assumptions and reporting month can be inspected',async function(){
  const {rows}=await db.query('SELECT calculation_details FROM emissions WHERE id=$1',[this.saved.record.id]);
  const c=rows[0].calculation_details;
  assert.equal(c.unit,this.input.unit);assert.equal(c.reportingPeriod,this.input.reportingPeriod);
  assert.equal(c.input,this.input.consumption);assert(c.formula.includes(this.input.unit));
  assert(c.source.includes('BDD'));assert(c.assumptions);assert(decimal(c.conversionFactor).eq('0.42'));
});
Given('a signed-in company user',function(){this.token=token;});
Given('an unauthenticated caller',function(){this.token=null;});
When('the user requests {string}',async function(route){this.response=await fetch(base+route,{headers:{...(this.token?{Authorization:'Bearer '+this.token}:{}),'x-user-id':'forged-admin'}});});
Then('the API status is {int}',function(status){assert.equal(this.response.status,status);});
Given('a monthly limit of {string} tonnes',function(limit){this.limit=limit;});
When('recorded monthly gross emissions are {string} tonnes',function(gross){this.threshold=emissionsThreshold(this.limit,gross,true);});
Then('the threshold status is {string}',function(status){assert.equal(this.threshold.status,status);});
Then('the remaining allowance is {string} tonnes',function(remaining){assert(decimal(this.threshold.remainingTonnes).eq(remaining));});

Given('a purchasable demonstration project with {string} tonnes',async function(stock){
 this.project='bdd-'+require('node:crypto').randomUUID();this.key='bdd-intent-'+require('node:crypto').randomUUID();
 await db.query("INSERT INTO offset_projects(id,name,location,country,type,standard,description,price_per_tonne,available_tco2e,lifecycle_status,registry_ref,registry_url,certification_evidence,certification_reviewed_at) VALUES($1,'BDD demonstration forest','PH','PH','Forest','Demo only','Fictional BDD fixture',12.5,$2,'Active','DEMO-BDD','https://example.test/demo','Synthetic test evidence',now())",[this.project,stock]);
});
When('the purchaser requests {string} tonnes',async function(quantity){
 this.purchaseInput={projectId:this.project,quantityTCO2e:quantity,idempotencyKey:this.key};
 const response=await fetch(base+'/api/marketplace/purchase',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.token},body:JSON.stringify(this.purchaseInput)});
 assert.equal(response.status,200);this.purchase=(await response.json()).data;
});
Then('one purchase is recorded with {string} tonnes remaining',async function(remaining){
 const rows=(await db.query('SELECT * FROM transactions WHERE project_id=$1',[this.project])).rows;assert.equal(rows.length,1);assert(decimal(rows[0].credits_tco2e).eq(this.purchaseInput.quantityTCO2e));
 assert(decimal((await db.query('SELECT available_tco2e FROM offset_projects WHERE id=$1',[this.project])).rows[0].available_tco2e).eq(remaining));
 const portfolio=await fetch(base+'/api/marketplace/portfolio',{headers:{Authorization:'Bearer '+this.token}});assert.equal(portfolio.status,200);
 const expected=(await db.query("SELECT sum(credits_tco2e)::text AS total FROM transactions WHERE company_id='bdd-a' AND status='Completed'")).rows[0].total;assert(decimal((await portfolio.json()).data.totalCreditsPurchased).eq(expected));
});
When('the same purchase intention is retried',async function(){
 const response=await fetch(base+'/api/marketplace/purchase',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.token},body:JSON.stringify(this.purchaseInput)});assert.equal(response.status,200);assert.deepEqual((await response.json()).data,this.purchase);
});
When('the company submits invalid quantity {string} and unit {string}',async function(quantity,unit){
 this.response=await fetch(base+'/api/emissions/calculate',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.token},body:JSON.stringify({category:'Purchased Electricity',consumption:quantity,unit,facility:'BDD HQ',reportingPeriod:'2026-12'})});
});
Then('a meaningful validation error is returned',async function(){assert(this.response.status>=400 && this.response.status<500);const j=await this.response.json();assert.equal(j.success,false);assert(String(j.error).length>3);});
Given('saved activity across two months and an empty intervening month',async function(){
 for(const [month,quantity]of [['2025-01','1000'],['2025-03','2000']]){const response=await fetch(base+'/api/emissions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.token},body:JSON.stringify({category:'Purchased Electricity',consumption:quantity,unit:'kWh',facility:'BDD history',reportingPeriod:month})});assert.equal(response.status,201);}
});
When('the company opens the monthly history',async function(){const r=await fetch(base+'/api/emissions/history?month=2025-03&range=3M&facility=BDD%20history',{headers:{Authorization:'Bearer '+this.token}});assert.equal(r.status,200);this.history=(await r.json()).data;});
Then('the history uses saved totals and marks the missing month',function(){const series=this.history.series;assert.equal(series.length,3);assert.equal(series[0].emissionsExact,'0.42');assert.equal(series[1].hasData,false);assert.equal(series[2].emissionsExact,'0.84');});
When('the purchaser downloads the purchase document',async function(){this.response=await fetch(base+'/api/transactions/'+this.purchase.order.id+'/document',{headers:{Authorization:'Bearer '+this.token}});});
Then('a PDF is generated from the authorized purchase',async function(){assert.equal(this.response.status,200);assert.match(this.response.headers.get('content-type'),/application\/pdf/);const bytes=Buffer.from(await this.response.arrayBuffer());assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
 // Verify the exact row supplied to the generator; text extraction/render review is recorded separately.
 const row=(await db.query('SELECT * FROM transactions WHERE id=$1',[this.purchase.order.id])).rows[0];assert.equal(row.document_snapshot.projectName,'BDD demonstration forest');assert(decimal(row.total_amount).eq('15.94'));
});
Given('the disposable PostgreSQL concurrency harness',function(){assert(require('node:fs').existsSync(path.join(__dirname,'../../run-local-concurrency.js')));});
When('competing customers attempt to oversell limited inventory',{timeout:200000},function(){const {spawnSync}=require('node:child_process');const r=spawnSync(process.execPath,['--use-system-ca',path.join(__dirname,'../../run-local-concurrency.js')],{encoding:'utf8',windowsHide:true,timeout:180000});this.concurrency={status:r.status,text:(r.stdout||'')+(r.stderr||'')};});
Then('the real PostgreSQL harness proves stock and request uniqueness',function(){assert.equal(this.concurrency.status,0,this.concurrency.text);assert.match(this.concurrency.text,/ten simultaneous identical keys/);assert.match(this.concurrency.text,/5000 \+ 5000/);assert.match(this.concurrency.text,/cannot oversell/);});
