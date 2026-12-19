// Server-only eBay sandbox inventory integration. Never import this in browser code.
const base = 'https://api.sandbox.ebay.com/sell/inventory/v1';
const format = 'FIXED_PRICE';
export class EbayListingError extends Error {
  constructor(stage, code, message, extra = {}) {
    super(message);
    this.name = 'EbayListingError';
    Object.assign(this, {stage, code, uncertain: false, ...extra});
  }
}
const err = (...args) => new EbayListingError(...args);
const check = (yes, name) => { if (!yes) throw err('validation', 'INVALID_INPUT', 'Invalid ' + name + '.'); };
const str = (s, max = 80) => typeof s === 'string' && !!s.trim() && s.length <= max;
const id = s => str(s, 100) && /^[a-z0-9._-]+$/i.test(s) && /[a-z0-9]/i.test(s);
const safe = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const conditions = new Set(['NEW','NEW_OTHER','NEW_WITH_DEFECTS','LIKE_NEW','USED_EXCELLENT','USED_VERY_GOOD','USED_GOOD','USED_ACCEPTABLE']);
const phases = new Set(['ready','offer','pending-create','pending-publish','published']);

export function createSandboxEbay({accessToken = process.env.EBAY_SANDBOX_ACCESS_TOKEN, marketplaceId = 'EBAY_US',
  environment = process.env.EBAY_ENVIRONMENT || 'sandbox', fetchImpl = globalThis.fetch, timeoutMs = 12000, onProgress} = {}) {
  if (environment !== 'sandbox') throw err('configuration','SANDBOX_ONLY','Production eBay requests are disabled.');
  if (!str(accessToken, 8192) || /[\r\n]/.test(accessToken)) throw err('configuration','AUTH_REQUIRED','Connect a Sandbox seller first.');
  check(/^EBAY_[A-Z]{2,3}$/.test(marketplaceId),'marketplace ID');
  check(typeof fetchImpl === 'function' && Number.isSafeInteger(timeoutMs) && timeoutMs >= 100 && timeoutMs <= 60000 &&
        (!onProgress || typeof onProgress === 'function'),'adapter configuration');
  const inFlight = new Set(), journal = new Map();
  const scrub = (s, fallback) => typeof s === 'string' ? s.replaceAll(accessToken,'[redacted]').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,350) : fallback;
  const pendingError = phase => err(phase,'NEEDS_RECONCILIATION','The previous eBay write is unconfirmed. A second write was not sent. Verify the item or offer on eBay before retrying.',{uncertain:true});
  async function save(sku, checkpoint) {
    journal.set(sku, checkpoint);
    try { await onProgress?.({environment:'sandbox',marketplaceId,sku,...checkpoint}); }
    catch { throw err('checkpoint','SAVE_FAILED','Could not store the publishing checkpoint. Verify eBay before retrying.',{uncertain:true}); }
  }
  async function call(stage, method, path, payload) {
    let response, body;
    const write = method !== 'GET', signal = AbortSignal.timeout(timeoutMs);
    try {
      response = await fetchImpl(base + path,{method,signal,redirect:'error',headers:{Authorization:'Bearer '+accessToken,
        'Content-Language':'en-US','Content-Type':'application/json',Accept:'application/json'},
        ...(payload === undefined ? {} : {body:JSON.stringify(payload)})});
      const text = await response.text();
      body = text ? JSON.parse(text) : {};
    } catch {
      throw err(stage, signal.aborted?'TIMEOUT':'NO_VERIFIED_RESPONSE','eBay Sandbox did not return a verifiable response.',{status:response?.status,uncertain:write});
    }
    const details = Array.isArray(body?.errors) ? body.errors.slice(0,8).map(e=>({id:String(e.errorId??''),
      message:scrub(e.message,'eBay rejected the request.'),category:e.category})) : [];
    if (!response.ok || details.length) {
      const status = response.status;
      throw err(stage,'EBAY_'+status,details[0]?.message || 'eBay Sandbox rejected the request.',{status,details,
        uncertain:write&&(status>=500 || [408,429].includes(status) || details.some(e=>e.category==='SYSTEM'))});
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw err(stage,'BAD_RESPONSE','Unexpected eBay response.',{uncertain:write});
    return body;
  }
  const absent = e => e.status === 404 && e.code === 'EBAY_404' ||
    e.status === 400 && e.details?.length && e.details.every(d => ['25701','25710','25713'].includes(d.id));
  function verifyOffer(o, sku, expected) {
    if (!o || o.sku !== sku || o.format !== format || o.marketplaceId !== marketplaceId || !id(o.offerId) ||
        (expected && expected !== o.offerId)) throw err('lookup','OFFER_MISMATCH','The saved offer does not match this seller SKU and marketplace.');
    return o;
  }
  async function lookup(sku, offerId) {
    if (offerId) return verifyOffer(await call('lookup','GET','/offer/'+encodeURIComponent(offerId)),sku,offerId);
    const query = new URLSearchParams({sku,marketplace_id:marketplaceId,format,limit:'100'});
    let page;
    try { page=await call('lookup','GET','/offer?'+query); }
    catch(e){ if(absent(e)) return null; throw e; }
    if (!Array.isArray(page.offers) || page.next || (Number.isInteger(page.total) && page.total !== page.offers.length))
      throw err('lookup','BAD_RESPONSE','Could not verify the full set of existing offers. No change was made.');
    if (page.offers.length>1) throw err('lookup','MULTIPLE_OFFERS','Multiple offers already match this SKU. No change was made.');
    return page.offers[0] ? verifyOffer(page.offers[0],sku) : null;
  }
  const liveId = o => o?.status === 'PUBLISHED' && id(o?.listing?.listingId) ? o.listing.listingId : null;
  async function finish(sku, offerId, listingId, reconciled) {
    await save(sku,{phase:'published',offerId,listingId});
    return {environment:'sandbox',status:'published',sku,offerId,listingId,reconciled,url:'https://www.sandbox.ebay.com/itm/'+encodeURIComponent(listingId)};
  }
  const ambiguous = e => e?.uncertain || e?.status === 409 || e?.details?.some(d=>/already|duplicate/i.test(d.message));

  async function publishFixedPrice(input = {}) {
    const {sku,title,description,condition,aspects,imageUrls,categoryId,price,merchantLocationKey,policies,offerId:knownOffer,listingId:knownListing,publishState} = input;
    check(id(sku) && sku.length <= 50,'SKU');
    check(str(title) && str(description,5000) && conditions.has(condition),'title, description, or condition');
    check(/^[0-9]{1,16}$/.test(categoryId??'')&&id(merchantLocationKey)&&merchantLocationKey.length<=36,'category or inventory location');
    check(price && typeof price.value === 'string' && /^\d{1,10}(?:\.\d{1,2})?$/.test(price.value) && Number(price.value)>0 &&
      /^[A-Z]{3}$/.test(price.currency),'price');
    const specifics=Object.entries(aspects??{});
    check(specifics.length>0 && specifics.length<=40 && specifics.every(([k,v])=>str(k,65)&&Array.isArray(v)&&v.length>0&&v.length<=12&&v.every(x=>str(x,225))),'item specifics');
    check(Array.isArray(imageUrls)&&imageUrls.length>=1&&imageUrls.length<=24,'photos');
    const images=imageUrls.map(v=>{let url;try{if(str(v,2000))url=new URL(v);}catch{}
      check(url?.protocol==='https:'&&!url.username&&!url.password&&url.hostname.includes('.'),'photo URL (HTTPS required)');return url.href;});
    check(images.length===new Set(images).size,'duplicate photos');
    const policyKeys=['fulfillmentPolicyId','paymentPolicyId','returnPolicyId'];
    check(policies&&policyKeys.every(k=>id(policies[k])),'seller policies');
    check((knownOffer==null||id(knownOffer))&&(knownListing==null||id(knownListing))&&(publishState==null||phases.has(publishState))&&
      (publishState!=='pending-publish'||knownOffer)&&(publishState!=='published'||knownListing),'publication checkpoint');
    if(inFlight.has(sku))throw err('lookup','IN_PROGRESS','This SKU is already being processed.');
    inFlight.add(sku);
    try {
      const prior=journal.get(sku)??{phase:publishState,offerId:knownOffer,listingId:knownListing};
      if ((knownOffer&&prior.offerId&&knownOffer!==prior.offerId)||(knownListing&&prior.listingId&&knownListing!==prior.listingId))
        throw err('lookup','CHECKPOINT_MISMATCH','Saved offer or listing IDs do not match.');
      const existing=await lookup(sku,prior.offerId??knownOffer);
      const li=liveId(existing);
      if(li)return await finish(sku,existing.offerId,li,true);
      if(knownListing||prior.listingId||prior.phase==='published'||existing?.listing?.listingId||existing?.status==='PUBLISHED')
        throw err('lookup','EXISTING_LISTING','This SKU already has listing history and will not be reposted.');
      if(prior.phase==='pending-publish'||(prior.phase==='pending-create'&&!existing))throw pendingError(prior.phase);
      if(existing&&existing.status!=='UNPUBLISHED')throw err('lookup','UNKNOWN_OFFER','The offer status was not confirmed.');
      const inventory={availability:{shipToLocationAvailability:{quantity:1}},condition,product:{title,description,aspects,imageUrls:images}};
      const offerFields={availableQuantity:1,categoryId:String(categoryId),listingDescription:safe(description).replace(/\r?\n/g,'<br>'),
        listingPolicies:{...Object.fromEntries(policyKeys.map(k=>[k,policies[k]])),bestOfferTerms:{bestOfferEnabled:false}},
        pricingSummary:{price},merchantLocationKey,listingDuration:'GTC'};
      await call('inventory','PUT','/inventory_item/'+encodeURIComponent(sku),inventory);
      let offerId=existing?.offerId;
      if(offerId){
        await save(sku,{phase:'offer',offerId});
        await call('offer','PUT','/offer/'+encodeURIComponent(offerId),offerFields);
      }else{
        await save(sku,{phase:'pending-create'});
        try {
          const offer=await call('offer','POST','/offer',{sku,marketplaceId,format,...offerFields});
          if(!id(offer.offerId))throw pendingError('pending-create');
          offerId=offer.offerId;
        }catch(e){
          let found;
          try{found=await lookup(sku);}catch{}
          if(liveId(found))return await finish(sku,found.offerId,liveId(found),true);
          if(found?.status==='UNPUBLISHED'){
            await save(sku,{phase:'offer',offerId:found.offerId});
            throw err('offer','OFFER_RECOVERED','Existing offer found. Review and retry to update that offer; this attempt did not publish.');
          }
          if(ambiguous(e))throw pendingError('pending-create');
          await save(sku,{phase:'ready'});
          throw e;
        }
        await save(sku,{phase:'offer',offerId});
      }
      await save(sku,{phase:'pending-publish',offerId});
      let listingId;
      try{
        const posted=await call('publish','POST','/offer/'+encodeURIComponent(offerId)+'/publish');
        if(!id(posted.listingId))throw pendingError('pending-publish');
        listingId=posted.listingId;
      }catch(e){
        let found;
        try{found=await lookup(sku,offerId);}catch{}
        if(liveId(found))return await finish(sku,offerId,liveId(found),true);
        if(ambiguous(e))throw pendingError('pending-publish');
        await save(sku,{phase:'offer',offerId});
        throw e;
      }
      return await finish(sku,offerId,listingId,false);
    }finally{inFlight.delete(sku);}
  }
  return Object.freeze({publishFixedPrice});
}
