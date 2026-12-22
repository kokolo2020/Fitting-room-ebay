import {measurementOrder,parseCapture} from './voice.js';
import {specs,makeListing,listingText,makeListingZip} from './capture.js';
const $ = (s, root=document) => root.querySelector(s);
const form=$('#item-form'), notes=$('#notice'), photoInput=$('#photos');
let current=null, photos=[], main=0, urls=[], choice=null;
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function show(message){notes.textContent=message;}
function values(){const item=Object.fromEntries(new FormData(form));item.offers=form.elements.offers.checked;item.locationConfirmed=form.elements.locationConfirmed.checked;return {...item,photos,main};}
function review(){const p=makeListing(values()), box=$('#draft-review');box.className='review-box';box.replaceChildren(el('h3',p.title||'Your eBay title'),el('p',p.description||'Listing description will appear here.'),el('p',p.readyIssues.length?'To check: '+p.readyIssues.join(' · '):'All capture checks complete. eBay seller publishing is not connected.'));}
form.addEventListener('input',review);
function offerFields(){for(const k of ['autoAccept','autoDecline'])form.elements[k].disabled=!form.elements.offers.checked;}
form.elements.offers.onchange=()=>{offerFields();review();};
for(const k of ['location','postcode'])form.elements[k].addEventListener('input',()=>{form.elements.locationConfirmed.checked=false;review();});
const db=new Promise((resolve,reject)=>{const r=indexedDB.open('fitting-room-seller-preview',1);r.onupgradeneeded=()=>r.result.createObjectStore('garments',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function store(mode, perform){const open=await db;return new Promise((resolve,reject)=>{const tx=open.transaction('garments',mode);const req=perform(tx.objectStore('garments'));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function measures(values={}){const box=$('#measurements');box.replaceChildren();for(const [name,title] of specs[form.elements.kind.value]){const l=el('label',title), i=el('input');i.name=name;i.type='number';i.min='.1';i.max='300';i.step='.1';i.inputMode='decimal';i.value=values[name]??'';l.append(i);box.append(l);}}
function thumb(blob){const i=el('img');i.className='thumb';i.alt='Garment photo';i.src=URL.createObjectURL(blob);urls.push(i.src);return i;}
function renderPhotos(){
  for(const u of urls)URL.revokeObjectURL(u);urls=[];
  const list=$('#photo-preview');list.replaceChildren();
  $('#photo-count').textContent=photos.length+' / 24 photos'+(photos.length?' · Main: photo '+(main+1):'');
  photos.forEach((file,index)=>{
    const group=el('div'), choose=el('button',index===main?'Main photo':'Make main'), rem=el('button','Remove');
    const img=thumb(file);img.alt='Garment photo '+(index+1);if(index===main)img.classList.add('cover');
    choose.type=rem.type='button';choose.setAttribute('aria-pressed',String(index===main));choose.onclick=()=>{main=index;renderPhotos();};
    rem.setAttribute('aria-label','Remove photo '+(index+1));rem.onclick=()=>{photos.splice(index,1);if(index<main)main--;else if(index===main)main=0;renderPhotos();};
    group.append(img,choose,rem);list.append(group);
  });
  review();
}
function switchTab(name){for(const url of urls)URL.revokeObjectURL(url);urls=[];for(const s of document.querySelectorAll('main section'))s.hidden=s.id!==name;for(const b of document.querySelectorAll('nav button')){if(b.dataset.tab===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}if(name==='listings')refresh().catch(()=>show('Could not read your local drafts.'));if(name==='capture')renderPhotos();if(name==='insights'){choice=null;renderComparisons();}}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>switchTab(b.dataset.tab);
form.elements.kind.onchange=()=>{measures(values());for(const n of document.querySelectorAll('[data-kind]'))n.hidden=n.dataset.kind!==form.elements.kind.value;updateVoiceOrder();review();};
function addPhotos(input){
  const chosen=[...input.files];let skipped=0,total=photos.reduce((x,y)=>x+y.size,0);
  for(const f of chosen){
    if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>12*1024*1024||photos.length>=24||total+f.size>100*1024*1024){skipped++;continue;}
    photos.push(f);total+=f.size;
  }
  input.value='';renderPhotos();show(skipped?skipped+' photo(s) skipped. Use JPEG, PNG or WebP, up to 12 MB each, 24 photos and 100 MB total.':'Photos added. Choose a main photo.');
}
for(const input of [photoInput,$('#camera')])input.onchange=()=>addPhotos(input);
function reset(){current=null;photos=[];main=0;form.reset();resetVoice();form.elements.kind.onchange();offerFields();renderPhotos();}
$('#clear').onclick=()=>{reset();show('New item ready.');};
const safeURL=id=>'https://www.ebay.com/itm/'+id;
const lookup=item=>[item.brand,item.design,item.size||item.tag,item.condition.startsWith('Pre-owned')?'pre-owned':item.condition].filter(Boolean).join(' ');
function soldURL(query){const u=new URL('https://www.ebay.com/sch/i.html');u.searchParams.set('_nkw',query);u.searchParams.set('LH_Sold','1');u.searchParams.set('LH_Complete','1');u.searchParams.set('_sop','13');return u.href;}
form.onsubmit=async event=>{
  event.preventDefault();const v=values();for(const k of ['brand','design','tag','location'])if(!v[k].trim()){show('Please fill in '+k+'.');return;}
  const preview=makeListing(v);if(preview.offerError){show(preview.offerError);window.scrollTo(0,0);return;}
  try{
    const previous=current?await store('readonly',s=>s.get(current)):null;
    const item={...v,id:current??crypto.randomUUID(),photos:[...photos],main,ebayId:previous?.ebayId??null,comparison:previous?.comparison??null,updated:Date.now()};
    item.size=item.size.trim()||item.tag.trim();for(const k of ['price','shipping','handling','quantity'])item[k]=Number(item[k]);
    await store('readwrite',s=>s.put(item));current=item.id;show('Draft saved on this device. Nothing was published.');switchTab('listings');
  }catch{show('Draft could not be saved. Check your browser storage.');}
};
function edit(item){
  reset();current=item.id;form.elements.kind.value=item.kind;form.elements.kind.onchange();measures(item);
  for(const input of form.elements)if(input.name&&Object.hasOwn(item,input.name)&&input.type!=='file'){
    if(input.type==='checkbox')input.checked=item[input.name]===true;else input.value=item[input.name]??'';
  }
  offerFields();photos=[...item.photos];main=Number.isInteger(item.main)&&item.main>=0&&item.main<photos.length?item.main:0;
  switchTab('capture');show('Editing your saved item.');
}
function download(blob,name){const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
async function refresh(){const list=$('#items'), all=await store('readonly',s=>s.getAll());list.replaceChildren();if(!all.length)list.append(el('p','No drafts yet. Start in Capture.'));for(const item of all.sort((a,b)=>b.updated-a.updated)){const card=el('article');if(item.photos[item.main])card.append(thumb(item.photos[item.main]));card.append(el('h3',item.brand+' '+item.design),el('p','Size '+item.size+' · $'+item.price.toFixed(2)+' · '+(item.shipping===0?'Free shipping':'$'+item.shipping.toFixed(2)+' shipping')),el('p',item.ebayId?'Linked to eBay · Views, offers and sales not synced':'Private draft · Not published'));if(item.comparison){const c=item.comparison;card.append(el('p','Recorded matching sale: $'+c.sold.toFixed(2)+(c.date?' · '+c.date:'')));}const actions=el('div');actions.className='actions';const editB=el('button','Edit draft'), research=el('button','Research price'), link=el('button',item.ebayId?'Update listing link':'Link existing listing');editB.onclick=()=>edit(item);research.onclick=()=>{switchTab('insights');choice=item.id;$('#insight-form').elements.query.value=lookup(item);$('#cost-form').reset();$('#ceiling').textContent='';if(item.comparison){for(const [k,v] of Object.entries(item.comparison))if($('#cost-form').elements[k])$('#cost-form').elements[k].value=v;}show('Compare the latest close match in eBay sold results.');};link.onclick=async()=>{const raw=prompt('Enter the existing eBay listing item number (9–15 digits).');if(!raw)return;const id=raw.trim();if(!/^\d{9,15}$/.test(id)){show('Enter the numeric eBay item number.');return;}const all=await store('readonly',s=>s.getAll());if(all.some(other=>other.id!==item.id&&other.ebayId===id)){show('That listing is already linked to another item.');return;}await store('readwrite',s=>s.put({...item,ebayId:id,updated:Date.now()}));show('Link saved. No listing created or modified on eBay.');await refresh();};const copy=el('button','Copy listing details'), pack=el('button','Download eBay pack');
copy.onclick=async()=>{try{await navigator.clipboard.writeText(listingText(item));show('Listing details copied.');}catch{show('Clipboard unavailable. Download the eBay pack instead.');}};
pack.onclick=async()=>{pack.disabled=true;try{download(await makeListingZip(item),'ebay-listing-'+item.id.slice(0,8)+'.zip');show('Downloaded listing details and original photos.');}catch{show('Could not create the eBay pack.');}finally{pack.disabled=false;}};
actions.append(editB,pack,copy,research,link);if(item.ebayId){const a=el('a','Open on eBay');a.href=safeURL(item.ebayId);a.target='_blank';a.rel='noopener noreferrer';actions.append(a);}else{const p=el('button','Publish · not connected');p.disabled=true;actions.append(p);}card.append(actions);list.append(card);}}
$('#insight-form').onsubmit=e=>{e.preventDefault();const q=e.currentTarget.elements.query.value.trim();if(q)window.open(soldURL(q),'_blank','noopener,noreferrer');};
$('#cost-form').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));const cents=k=>Math.round(Number(v[k])*100);const n=cents('sold')-cents('fees')-cents('postage')-cents('profit');$('#ceiling').textContent='Latest matching sale entered: $'+Number(v.sold).toFixed(2)+(v.date?' on '+v.date:'')+'. '+(n<=0?'Pass at these costs: no budget left to buy.':'Maximum buy price: $'+(n/100).toFixed(2)+'.');try{saveComparison($('#insight-form').elements.query.value,v,n);}catch{show('Could not save the sourcing comparison.');}if(choice){try{const item=await store('readonly',s=>s.get(choice));if(item){const comparison={...v,sold:Number(v.sold)};await store('readwrite',s=>s.put({...item,comparison}));show('Recorded matching sale saved to the item.');}}catch{show('Calculated the price, but could not save this comparison.');}}};

function renderComparisons(){
  const list=$('#comparisons');list.replaceChildren();
  let data=[];try{data=JSON.parse(localStorage.getItem('fitting-room-sourcing')||'[]');}catch{}
  if(!Array.isArray(data))data=[];
  data.sort((a,b)=>(b.recentSold??-1)-(a.recentSold??-1));
  if(!data.length)list.append(el('p','No sourcing comparisons recorded yet.'));
  for(const comp of data){
    const card=el('article');card.append(el('h3',comp.query),el('p','Last sale entered: $'+comp.sold.toFixed(2)+(comp.date?' · '+comp.date:'')+(comp.recentSold===null?'':' · '+comp.recentSold+' sold in 30 days')+(comp.active===null?'':' · '+comp.active+' active')));
    card.append(el('p',comp.ceiling<=0?'Pass at these costs.':'Maximum buy price: $'+(comp.ceiling/100).toFixed(2)));
    try{const u=new URL(comp.source);if(u.protocol==='https:'&&/(^|\.)ebay\.(com|com\.au|co\.uk|ca|de)$/.test(u.hostname)){const a=el('a','View sold comparison');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}}catch{}
    list.append(card);
  }
}
function saveComparison(query,input,ceiling){
  const normalized=query.trim().slice(0,140);if(!normalized)return;
  let data;try{data=JSON.parse(localStorage.getItem('fitting-room-sourcing')||'[]');}catch{data=[];}
  if(!Array.isArray(data))data=[];
  const entry={query:normalized,sold:Number(input.sold),date:input.date,source:input.source,recentSold:input.recentSold===''?null:Number(input.recentSold),active:input.active===''?null:Number(input.active),ceiling};
  data=[entry,...data.filter(x=>x.query.toLowerCase()!==normalized.toLowerCase())].slice(0,40);
  localStorage.setItem('fitting-room-sourcing',JSON.stringify(data));
  renderComparisons();
}
const voiceText=$('#voice-text'), voiceReview=$('#voice-review'), voiceStatus=$('#voice-status'), voiceApply=$('#voice-apply'), voiceGuide=$('#voice-guide'), voiceStart=$('#voice-start'), voiceStop=$('#voice-stop');
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
const extraNames={condition:'Condition',price:'Buy It Now (USD)',shipping:'Buyer shipping (USD)',tag:'Tag size'};
let recognition=null, guideIndex=-1;
const voiceFields=()=>measurementOrder[form.elements.kind.value];
function updateVoiceOrder(){
  $('#voice-order').replaceChildren(...voiceFields().map(([k,label])=>el('li',label+' (cm)')));
  guideIndex=-1;voiceGuide.textContent='Guide me one field at a time';voicePreview();
}
function resetVoice(){
  if(recognition){const active=recognition;recognition=null;active.abort();}
  voiceStart.disabled=!Speech;voiceStop.hidden=true;voiceText.value='';guideIndex=-1;
  voiceStatus.textContent=Speech?'You can also type or use your keyboard’s microphone.':'This browser does not offer built-in dictation. Use your keyboard microphone in “What I said”, or type the values.';
}
function voicePreview(){
  const raw=voiceText.value.trim();voiceReview.hidden=!raw;
  const result=raw?parseCapture(raw,form.elements.kind.value,voiceFields()[guideIndex]?.[0]):{values:{}};
  voiceApply.disabled=!raw||!!result.error||!Object.keys(result.values).length;
  const names={...Object.fromEntries(voiceFields()),...extraNames};
  voiceReview.replaceChildren(el('p',result.error||Object.entries(result.values).map(([key,value])=>names[key]+': '+value+(key in extraNames?'':' cm')).join(' · ')));
  return result;
}
voiceText.addEventListener('input',voicePreview);
function nextGuide(){
 const step=voiceFields()[guideIndex];voiceText.value='';voicePreview();
 if(!step){guideIndex=-1;voiceGuide.textContent='Guide me one field at a time';voiceStatus.textContent='Measurements complete. You can now dictate condition, price and shipping together.';return;}
 voiceStatus.textContent='Step '+(guideIndex+2)+': '+step[1]+' in centimetres. Say or type just the number, then apply it.';
 voiceGuide.textContent='Exit guided mode';
}
voiceGuide.onclick=()=>{
 if(guideIndex>=0){guideIndex=-1;voiceGuide.textContent='Guide me one field at a time';voiceStatus.textContent='Say all five numbers in order, or name any field.';voicePreview();return;}
 if(voiceText.value.trim()){voiceStatus.textContent='Apply or clear the current transcript before switching modes.';return;}
 guideIndex=0;nextGuide();
};
voiceApply.onclick=()=>{
 const result=voicePreview();if(result.error||!Object.keys(result.values).length)return;
 const target=voiceFields()[guideIndex]?.[0];
 for(const [key,value] of Object.entries(result.values))form.elements.namedItem(key).value=String(value);
 review();voiceStatus.textContent='Fields updated. Review the draft before saving.';
 voiceText.value='';voicePreview();
 if(target&&target in result.values){guideIndex++;nextGuide();}
};
voiceStart.onclick=()=>{
 if(!Speech||recognition)return;
 if(voiceText.value.trim()){voiceStatus.textContent='Apply or clear the current transcript before recording another.';return;}
 const rec=new Speech();recognition=rec;rec.lang='en-US';rec.interimResults=true;rec.continuous=false;let received=false, problem='';
 voiceStart.disabled=true;voiceStop.hidden=false;voiceApply.disabled=true;
 rec.onstart=()=>{voiceStatus.textContent=guideIndex<0?'Listening. Speak the measurements in order, or name the fields.':'Listening for '+voiceFields()[guideIndex][1]+'.';};
 rec.onresult=e=>{if(recognition!==rec)return;voiceText.value=Array.from(e.results,r=>r[0]?.transcript||'').join(' ');received=Array.from(e.results).some(r=>r.isFinal);};
 rec.onerror=e=>{problem=e.error==='not-allowed'?'Microphone access was not allowed. Use the keyboard microphone or type.':'Voice did not finish. Try again, or use the keyboard microphone.';};
 rec.onend=()=>{
   if(recognition!==rec)return;
   recognition=null;voiceStart.disabled=false;voiceStop.hidden=true;voicePreview();
   voiceStatus.textContent=problem||(received?'Review what I heard, then tap Apply to draft.':'No final speech received. Review any text or try again.');
 };
 try{rec.start();}catch{recognition=null;voiceStart.disabled=false;voiceStop.hidden=true;voiceStatus.textContent='Could not start the microphone. Use keyboard dictation or type.';}
};
voiceStop.onclick=()=>recognition?.stop();
resetVoice();
form.elements.kind.onchange();offerFields();review();window.addEventListener('pagehide',()=>urls.forEach(URL.revokeObjectURL));

