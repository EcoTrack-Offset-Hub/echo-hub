const assert = require('node:assert/strict');
const catalog = require('../data/source-references.json');
assert.equal(Object.keys(catalog.categoryReviewNeeds).length,7);
for(const row of catalog.factors) {
  assert.equal(row.sourceVerified,true);
  assert.equal(row.approvedForCurrentCalculation,false,'Source existence is not methodology approval');
  assert(new URL(row.documentUrl).protocol==='https:');assert(row.reason.length>30);
}
for(const row of catalog.projects) {
  assert.equal(row.purchasable,false);
  assert.equal(new URL(row.registryUrl).hostname,'registry.verra.org');
  for(const name of ['availableTCO2e','pricePerTonne','price','available'])assert.equal(row[name],undefined,'Reference listings must not assert saleable inventory');
}
assert(catalog.projects.find(p=>p.registryId==='VCS 5170').observedStatus.includes('Pipeline'));
console.log('PASS: primary source provenance is distinct from factor applicability, registry certification and saleable inventory.');
