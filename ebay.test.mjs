import test from 'node:test';
import assert from 'node:assert/strict';
import {createSandboxEbay} from './ebay.mjs';
const input = {sku:'FR-0001',title:'Example grey T-shirt size M',description:'Pre-owned. Chest: 52 cm.',
  condition:'USED_GOOD',aspects:{Brand:['Example'],Size:['M']},imageUrls:['https://example.com/photo.jpg'],
  categoryId:'15687',price:{currency:'USD',value:'9.99'},merchantLocationKey:'KH-1',
  policies:{fulfillmentPolicyId:'10',paymentPolicyId:'20',returnPolicyId:'30'}};
const existing = {sku:input.sku,marketplaceId:'EBAY_US',format:'FIXED_PRICE',offerId:'41',status:'UNPUBLISHED'};
const published = {...existing,status:'PUBLISHED',listing:{listingId:'55'}};
const response = (status,json) => new Response(json == null ? null : JSON.stringify(json),{status});
const make = (replies, onProgress) => {
  const requests=[];
  const adapter=createSandboxEbay({accessToken:'mock-only',onProgress,fetchImpl:async(url,options)=>{
    assert.ok(url.startsWith('https://api.sandbox.ebay.com/sell/inventory/v1/'));
    assert.equal(options.redirect,'error');
    requests.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});
    assert.ok(replies.length,'unexpected API call');
    const next=replies.shift();
    if(next instanceof Error)throw next;
    return next;
  }});
  return {adapter,requests};
};
test('creates and publishes exactly one offer, with privacy-preserving identifiers and checkpoints',async()=>{
  const states=[];const {adapter,requests}=make([response(200,{offers:[]}),response(204),response(201,{offerId:'41'}),response(200,{listingId:'55'})],c=>states.push(c));
  const result=await adapter.publishFixedPrice(input);
  assert.equal(result.listingId,'55');
  assert.equal(result.url,'https://www.sandbox.ebay.com/itm/55');
  assert.deepEqual(requests.map(x=>x.method),['GET','PUT','POST','POST']);
  assert.match(requests[0].url,/marketplace_id=EBAY_US/);
  assert.deepEqual(requests[1].body.product.imageUrls,input.imageUrls);
  assert.equal(requests[2].body.listingPolicies.bestOfferTerms.bestOfferEnabled,false);
  assert.deepEqual(states.map(x=>x.phase),['pending-create','offer','pending-publish','published']);
});
test('already published only looks up; never edits or creates',async()=>{
  const {adapter,requests}=make([response(200,{offers:[published]})]);
  assert.equal((await adapter.publishFixedPrice(input)).reconciled,true);
  assert.deepEqual(requests.map(x=>x.method),['GET']);
});
test('unpublished existing offer is updated and reused',async()=>{
  const {adapter,requests}=make([response(200,existing),response(204),response(204),response(200,{listingId:'55'})]);
  await adapter.publishFixedPrice({...input,offerId:'41',publishState:'offer'});
  assert.deepEqual(requests.map(x=>x.method),['GET','PUT','PUT','POST']);
  assert.match(requests[2].url,/offer\/41$/);
  assert.equal(requests[2].body.sku,undefined);
});
test('lost publish response resolves by reading the same offer after write',async()=>{
  const {adapter,requests}=make([response(200,{offers:[]}),response(204),response(201,{offerId:'41'}),
    new Error('network'),response(200,published)]);
  assert.equal((await adapter.publishFixedPrice(input)).reconciled,true);
  assert.deepEqual(requests.map(x=>x.method),['GET','PUT','POST','POST','GET']);
});
test('ambiguous create does not submit again on retry',async()=>{
  const {adapter,requests}=make([response(200,{offers:[]}),response(204),new Error('network'),response(200,{offers:[]}),response(200,{offers:[]})]);
  await assert.rejects(adapter.publishFixedPrice(input),{code:'NEEDS_RECONCILIATION'});
  await assert.rejects(adapter.publishFixedPrice(input),{code:'NEEDS_RECONCILIATION'});
  assert.equal(requests.filter(x=>x.method==='POST').length,1);
});
test('ambiguous publish checkpoint blocks re-publish after process restart',async()=>{
  const {adapter,requests}=make([response(200,existing)]);
  await assert.rejects(adapter.publishFixedPrice({...input,offerId:'41',publishState:'pending-publish'}),{code:'NEEDS_RECONCILIATION'});
  assert.deepEqual(requests.map(x=>x.method),['GET']);
});
test('validation and a production configuration fail before network access',async()=>{
  assert.throws(()=>createSandboxEbay({environment:'production',accessToken:'a'}),{code:'SANDBOX_ONLY'});
  const {adapter,requests}=make([]);
  await assert.rejects(adapter.publishFixedPrice({...input,imageUrls:['http://example.com/photo.jpg']}),{code:'INVALID_INPUT'});
  assert.equal(requests.length,0);
});
test('saved checkpoint failure stops before non-idempotent writes',async()=>{
  const {adapter,requests}=make([response(200,{offers:[]}),response(204)],()=>{throw Error('storage');});
  await assert.rejects(adapter.publishFixedPrice(input),{code:'SAVE_FAILED'});
  assert.deepEqual(requests.map(x=>x.method),['GET','PUT']);
});
test('a second local request for the same SKU is rejected while the first is active',async()=>{
  let resolveGet;
  const adapter=createSandboxEbay({accessToken:'mock-only',fetchImpl:()=>new Promise(r=>{resolveGet=r;})});
  const first=adapter.publishFixedPrice(input);
  await assert.rejects(adapter.publishFixedPrice(input),{code:'IN_PROGRESS'});
  resolveGet(response(200,{offers:[published]}));
  assert.equal((await first).reconciled,true);
});
