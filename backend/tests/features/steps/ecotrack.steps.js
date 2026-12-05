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
