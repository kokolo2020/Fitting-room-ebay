export const specs={
  shirt:[['length','Length'],['shoulders','Shoulder to shoulder'],['chest','Chest width (pit to pit)'],['sleeve','Sleeve'],['neck','Neck opening width'],['hem','Hem width']],
  pants:[['waist','Waist width'],['rise','Front rise'],['backRise','Back rise'],['hips','Hip width'],['thigh','Thigh width'],['inseam','Inseam'],['outseam','Outseam'],['hem','Leg opening width']]
};
const txt=x=>String(x??'').trim().replace(/\s+/g,' ');
const currencies=x=>Number(x).toFixed(2);
export function makeListing(item){
  const tag=txt(item.tag), size=txt(item.size)||tag, brand=txt(item.brand), design=txt(item.design);
  const title=txt(item.title)||[brand,design,txt(item.color),size?'Size '+size:''].filter(Boolean).join(' ').slice(0,80).trimEnd();
  const measurements=(specs[item.kind]??[]).flatMap(([k,label])=>item[k]?[label+': '+item[k]+' cm']:[]);
  const description=String(item.description??'').trim()||[
    [brand,design].filter(Boolean).join(' '), [item.color,item.condition,item.origin?'Made in '+item.origin:''].map(txt).filter(Boolean).join(' · '),
    tag?'Tagged size '+tag+(size!==tag?' · Listed as '+size:''):'', [item.material,item.fit,item.kind==='shirt'?item.neckline:'',item.kind==='shirt'?item.sleeveType:''].map(txt).filter(Boolean).join(' · '),
    measurements.length?'Approximate measurements (laid flat)\n'+measurements.join('\n'):'', String(item.notes??'').trim()?'Condition notes: '+String(item.notes).trim():''
  ].filter(Boolean).join('\n\n');
  const photoCount=item.photos?.length??0;
  const readyIssues=[!photoCount?'Add a photo':null,!brand?'Enter brand':null,!design?'Enter design or model':null,!tag?'Enter tag size':null,!txt(item.color)?'Enter color':null,!txt(item.department)?'Select department':null,!txt(item.sizeType)?'Select size type':null,!item.locationConfirmed?'Confirm actual ship-from location':null,!txt(item.postcode)?'Enter ship-from postcode':null,!txt(item.service)?'Enter the shipping service':null].filter(Boolean);
  const offerError=item.offers&&(item.autoAccept&&Number(item.autoAccept)>Number(item.price)||item.autoDecline&&Number(item.autoDecline)>=Number(item.price)||item.autoAccept&&item.autoDecline&&Number(item.autoDecline)>Number(item.autoAccept))?'Check offer thresholds: decline must not exceed auto-accept, and neither may exceed Buy It Now.':'';
  return {title,description,readyIssues,offerError,photoCount,
    price:Number(item.price),shipping:Number(item.shipping),quantity:Number(item.quantity??1),
    shippingSummary:Number(item.shipping)===0?'Free shipping':'$'+currencies(item.shipping)+' buyer shipping'};
}
export function orderedPhotos(photos=[],cover=0){if(!Number.isInteger(cover)||cover<0||cover>=photos.length)cover=0;return photos.length?[photos[cover],...photos.filter((_,i)=>i!==cover)]:[];}
export function listingText(item){
  const p=makeListing(item);
  return [p.title,p.description,'LISTING SETUP (not buyer description)',
    'Buy It Now: $'+currencies(p.price)+' USD · Quantity: '+p.quantity,
    p.shippingSummary+' · Destination: '+(item.destination||'United States'),
    'Ship from: '+[item.location,item.postcode].filter(Boolean).join(' · '),
    'Handling: '+item.handling+' business days'+(item.service?' · '+item.service:''),
    item.department?'Department: '+item.department:'',
    item.sizeType?'Size type: '+item.sizeType:'',
    item.sku?'SKU: '+item.sku:'',
    item.offers?'Best Offer on'+(item.autoAccept?' · Auto-accept: $'+currencies(item.autoAccept):'')+(item.autoDecline?' · Decline below: $'+currencies(item.autoDecline):''):'Best Offer off',
    item.weight?'Packed weight: '+item.weight+' g':'',
    [item.packageLength,item.packageWidth,item.packageHeight].some(Boolean)?'Package L × W × H (cm): '+[item.packageLength,item.packageWidth,item.packageHeight].map(v=>v||'—').join(' × '):'',
    item.returns?'Returns: '+item.returns:'',
    p.readyIssues.length?'Still to check: '+p.readyIssues.join('; '):''
  ].filter(Boolean).join('\n\n');
}
const enc=new TextEncoder(), u16=(v,o,n)=>v.setUint16(o,n,true),u32=(v,o,n)=>v.setUint32(o,n,true);
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?(i>>>1)^0xedb88320:i>>>1;return i>>>0;});
const crc32=b=>{let c=0xffffffff;for(const x of b)c=(c>>>8)^crcTable[(c^x)&255];return (c^0xffffffff)>>>0;};
export async function makeListingZip(item){
  const originals=orderedPhotos(item.photos,item.main);
  const entries=[['listing.txt',new Blob([listingText(item)],{type:'text/plain'})]];
  const {photos,main,comparison,...fields}=item;
  const names=originals.map((b,i)=>'photos/'+String(i+1).padStart(2,'0')+(i===0?'-cover':'')+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.type]||'img'));
  entries.push(['listing.json',new Blob([JSON.stringify({formatVersion:2,...fields,listing:makeListing(item),photoFiles:names},null,2)],{type:'application/json'})]);
  originals.forEach((b,i)=>entries.push([names[i],b]));
  const local=[], central=[];let offset=0, dirSize=0;
  for(const [name,blob] of entries){
    const n=enc.encode(name), b=new Uint8Array(await blob.arrayBuffer()), c=crc32(b), lh=new Uint8Array(30), ch=new Uint8Array(46), l=new DataView(lh.buffer),d=new DataView(ch.buffer);
    u32(l,0,0x04034b50);u16(l,4,20);u16(l,12,33);u32(l,14,c);u32(l,18,b.length);u32(l,22,b.length);u16(l,26,n.length);
    u32(d,0,0x02014b50);u16(d,4,20);u16(d,6,20);u16(d,14,33);u32(d,16,c);u32(d,20,b.length);u32(d,24,b.length);u16(d,28,n.length);u32(d,42,offset);
    local.push(lh,n,blob);central.push(ch,n);offset+=lh.length+n.length+blob.size;dirSize+=ch.length+n.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);u32(e,0,0x06054b50);u16(e,8,entries.length);u16(e,10,entries.length);u32(e,12,dirSize);u32(e,16,offset);
  return new Blob([...local,...central,end],{type:'application/zip'});
}
