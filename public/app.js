const $ = (s, root=document) => root.querySelector(s);
const form=$('#item-form'), notes=$('#notice'), photoInput=$('#photos');
const specs={shirt:[['length','Length'],['shoulders','Shoulder to shoulder'],['chest','Chest width'],['sleeve','Sleeve'],['hem','Hem width']],pants:[['waist','Waist width'],['rise','Front rise'],['inseam','Inseam'],['outseam','Outseam'],['hem','Leg opening width']]};
let current=null, photos=[], main=0, urls=[], choice=null;
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function show(message){notes.textContent=message;}
const db=new Promise((resolve,reject)=>{const r=indexedDB.open('fitting-room-seller-preview',1);r.onupgradeneeded=()=>r.result.createObjectStore('garments',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function store(mode, perform){const open=await db;return new Promise((resolve,reject)=>{const tx=open.transaction('garments',mode);const req=perform(tx.objectStore('garments'));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function measures(values={}){const box=$('#measurements');box.replaceChildren();for(const [name,title] of specs[form.elements.kind.value]){const l=el('label',title), i=el('input');i.name=name;i.type='number';i.min='.1';i.max='300';i.step='.1';i.inputMode='decimal';i.value=values[name]??'';l.append(i);box.append(l);}}
function thumb(blob){const i=el('img');i.className='thumb';i.alt='Garment photo';i.src=URL.createObjectURL(blob);urls.push(i.src);return i;}
function renderPhotos(){const list=$('#photo-preview');list.replaceChildren();photos.forEach((file,index)=>{const group=el('div'), choose=el('button',index===main?'Main photo':'Make main'), rem=el('button','Remove');choose.type=rem.type='button';choose.setAttribute('aria-pressed',String(index===main));choose.onclick=()=>{main=index;renderPhotos();};rem.setAttribute('aria-label','Remove photo '+(index+1));rem.onclick=()=>{photos.splice(index,1);if(index<main)main--;else if(index===main)main=0;renderPhotos();};group.append(thumb(file),choose,rem);list.append(group);});}
function switchTab(name){for(const url of urls)URL.revokeObjectURL(url);urls=[];for(const s of document.querySelectorAll('main section'))s.hidden=s.id!==name;for(const b of document.querySelectorAll('nav button')){if(b.dataset.tab===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}if(name==='listings')refresh().catch(()=>show('Could not read your local drafts.'));if(name==='capture')renderPhotos();if(name==='insights'){choice=null;renderComparisons();}}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>switchTab(b.dataset.tab);
form.elements.kind.onchange=()=>measures();
photoInput.onchange=()=>{const chosen=[...photoInput.files]; const ok=chosen.filter(f=>/^image\/(jpeg|png|webp)$/.test(f.type)&&f.size<=12*1024*1024);photos=[...photos,...ok].slice(0,8);photoInput.value='';renderPhotos();show(ok.length!==chosen.length?'Use JPEG, PNG or WebP images up to 12 MB. Up to eight photos are kept.':'Photos added to the draft.');};
function reset(){current=null;photos=[];main=0;form.reset();measures();renderPhotos();}
$('#clear').onclick=()=>{reset();show('New item ready.');};
const safeURL=id=>'https://www.ebay.com/itm/'+id;
const lookup=item=>[item.brand,item.design,item.size||item.tag,item.condition.startsWith('Pre-owned')?'pre-owned':item.condition].filter(Boolean).join(' ');
function soldURL(query){const u=new URL('https://www.ebay.com/sch/i.html');u.searchParams.set('_nkw',query);u.searchParams.set('LH_Sold','1');u.searchParams.set('LH_Complete','1');u.searchParams.set('_sop','13');return u.href;}
form.onsubmit=async event=>{event.preventDefault();const values=Object.fromEntries(new FormData(form));for(const k of ['brand','design','tag','location'])if(!values[k].trim()){show('Please fill in '+k+'.');return;}const previous=current?await store('readonly',s=>s.get(current)):null;const item={...values,id:current??crypto.randomUUID(),photos:[...photos],main,ebayId:previous?.ebayId??null,comparison:previous?.comparison??null,updated:Date.now()};item.size=item.size.trim()||item.tag.trim();item.price=Number(item.price);item.shipping=Number(item.shipping);item.handling=Number(item.handling);try{await store('readwrite',s=>s.put(item));current=item.id;show('Draft saved on this device. Nothing was published.');switchTab('listings');}catch{show('Draft could not be saved. Check your browser storage.');}};
function edit(item){reset();current=item.id;form.elements.kind.value=item.kind;measures(item);for(const input of form.elements){if(input.name&&Object.hasOwn(item,input.name)&&input.type!=='file')input.value=item[input.name]??'';}photos=[...item.photos];main=item.main;switchTab('capture');show('Editing your saved item.');}
async function refresh(){const list=$('#items'), all=await store('readonly',s=>s.getAll());list.replaceChildren();if(!all.length)list.append(el('p','No drafts yet. Start in Capture.'));for(const item of all.sort((a,b)=>b.updated-a.updated)){const card=el('article');if(item.photos[item.main])card.append(thumb(item.photos[item.main]));card.append(el('h3',item.brand+' '+item.design),el('p','Size '+item.size+' · $'+item.price.toFixed(2)+' · '+(item.shipping===0?'Free shipping':'$'+item.shipping.toFixed(2)+' shipping')),el('p',item.ebayId?'Linked to eBay · Views, offers and sales not synced':'Private draft · Not published'));if(item.comparison){const c=item.comparison;card.append(el('p','Recorded matching sale: $'+c.sold.toFixed(2)+(c.date?' · '+c.date:'')));}const actions=el('div');actions.className='actions';const editB=el('button','Edit draft'), research=el('button','Research price'), link=el('button',item.ebayId?'Update listing link':'Link existing listing');editB.onclick=()=>edit(item);research.onclick=()=>{switchTab('insights');choice=item.id;$('#insight-form').elements.query.value=lookup(item);$('#cost-form').reset();$('#ceiling').textContent='';if(item.comparison){for(const [k,v] of Object.entries(item.comparison))if($('#cost-form').elements[k])$('#cost-form').elements[k].value=v;}show('Compare the latest close match in eBay sold results.');};link.onclick=async()=>{const raw=prompt('Enter the existing eBay listing item number (9–15 digits).');if(!raw)return;const id=raw.trim();if(!/^\d{9,15}$/.test(id)){show('Enter the numeric eBay item number.');return;}const all=await store('readonly',s=>s.getAll());if(all.some(other=>other.id!==item.id&&other.ebayId===id)){show('That listing is already linked to another item.');return;}await store('readwrite',s=>s.put({...item,ebayId:id,updated:Date.now()}));show('Link saved. No listing created or modified on eBay.');await refresh();};actions.append(editB,research,link);if(item.ebayId){const a=el('a','Open on eBay');a.href=safeURL(item.ebayId);a.target='_blank';a.rel='noopener noreferrer';actions.append(a);}else{const p=el('button','Publish · not connected');p.disabled=true;actions.append(p);}card.append(actions);list.append(card);}}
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
measures();window.addEventListener('pagehide',()=>urls.forEach(URL.revokeObjectURL));

