export const measurementOrder={
  shirt:[['length','Length'],['chest','Chest'],['shoulders','Shoulder'],['sleeve','Sleeve'],['neck','Neck']],
  pants:[['waist','Waist'],['rise','Front rise'],['inseam','Inseam'],['outseam','Outseam'],['hem','Leg opening']]
};
const aliases={
 length:'(?:body )?length',chest:'chest(?: width)?|pit to pit',shoulders:'shoulder(?:s| width| to shoulder)?',
 sleeve:'sleeve(?:s| length)?',neck:'neck(?: width| opening width| opening)?',waist:'waist(?: width)?',
 rise:'(?:front )?rise',inseam:'in[ -]?seam',outseam:'out[ -]?seam',hem:'leg opening(?: width)?|hem(?: width)?'
};
const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens='zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const number=String.raw`(?:\d+(?:\.\d+)?|(?:one|two|three) hundred(?: and)?(?: (?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?)?|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)`;
function numeric(s){
 if(/^\d+(\.\d+)?$/.test(s))return Number(s);
 if(s.includes(' hundred')){
   const [lead,tail='']=s.split(/ hundred(?: and)? ?/);
   return small.indexOf(lead)*100+(tail?numeric(tail):0);
 }
 const a=s.split(/[ -]/);
 const v=tens.indexOf(a[0]);
 return v>=2?v*10+(a[1]?small.indexOf(a[1]):0):small.indexOf(a[0]);
}
const valid=n=>Number.isFinite(n)&&n>=.1&&n<=300&&Math.abs(n*10-Math.round(n*10))<.00001;
export function parseMeasurements(raw,kind='shirt',target=''){
 const order=measurementOrder[kind]??measurementOrder.shirt;
 const s=String(raw??'').trim().toLowerCase().replace(/[–—]/g,'-');
 if(!s)return {values:{},error:'Say or type the measurements first.'};
 if(/\b(?:inches?|inch|negative|minus|point)\b|["″]|(?:^|[ ,])[-+]\s*\d/.test(s))return {values:{},error:'Use positive values in centimetres; type decimal values like 53.5.'};
 const vals={};
 const store=(key,token)=>{const n=numeric(token);if(!valid(n)||key in vals)return false;vals[key]=n;return true;};
 const keys=new Map(order.map(([key])=>[key,new RegExp('^(?:'+aliases[key]+')\\b')]));
 // Explicit step numbers avoid confusing a step label with the measurement.
 let rest=s.replace(/^(?:change|set|correct|update)\s+/,'').trim();
 const skip=str=>str.replace(/^(?:[\s,;.]+|and\b\s*)+/,'');
 const stepNames=['two','three','four','five','six'];
 while(rest){
   let key, after;
   const step=/^(?:number|step)\s+([2-6]|two|three|four|five|six)\b/.exec(rest);
   if(step){
     const i=/\d/.test(step[1])?Number(step[1])-2:stepNames.indexOf(step[1]);
     key=order[i]?.[0]; if(!key)break;
     after=skip(rest.slice(step[0].length));
     const name=keys.get(key).exec(after); if(name) after=after.slice(name[0].length);
   }else{
     for(const [k,re] of keys){
       const label=re.exec(rest);if(label){key=k;after=rest.slice(label[0].length);break;}
     }
   }
   if(!key)break;
   after=after.replace(/^\s*(?:(?:is|to|at)\b\s*|[:=]\s*)?/,'');
   const n=new RegExp('^('+number+')(?![a-z0-9.])').exec(after);
   if(!n||!store(key,n[1]))return {values:{},error:'I couldn’t match one value per field. Check the transcript or try again.'};
   rest=skip(after.slice(n[0].length).replace(/^\s*(?:cm|centimetres?|centimeters?)\b/,''));
 }
 if(Object.keys(vals).length)return rest?{values:{},error:'I didn’t understand the whole line. Use only the measurement names and values.'}:{values:vals};
 let m, tail=s, tokens=[];
 while(tail){
   m=new RegExp('^('+number+')(?![a-z0-9.])').exec(tail);
   if(!m)return {values:{},error:'Use the numbered order or say a field name, like “Chest 53”.'};
   tokens.push(m[1]);
   tail=skip(tail.slice(m[0].length).replace(/^\s*(?:cm|centimetres?|centimeters?)\b/,''));
 }
 if(target&&keys.has(target)&&tokens.length===1&&store(target,tokens[0]))return {values:vals};
 if(tokens.length!==order.length)return {values:{},error:'Say all '+order.length+' values in order, or name the fields you want to fill.'};
 for(const [[key],token] of order.map((field,i)=>[field,tokens[i]]))if(!store(key,token))return {values:{},error:'Each measurement must be between 0.1 and 300 cm.'};
 return {values:vals};
}

const conditions=[
 [/^(?:pre[ -]?owned |used )?good$/,'Pre-owned: Good'],
 [/^(?:pre[ -]?owned |used )?very good$/,'Pre-owned: Very Good'],
 [/^(?:pre[ -]?owned |used )?excellent$/,'Pre-owned: Excellent'],
 [/^(?:pre[ -]?owned |used )?acceptable$/,'Pre-owned: Acceptable'],
 [/^new with tags?$/,'New with tags'],[/^new without tags?$/,'New without tags'],[/^new with defects?$/,'New with defects']
];
function money(raw){
 let s=raw.replace(/^(?:is\b|to\b|of\b|[:=])\s*/,'').trim();
 if(s==='free')return 0;
 s=s.replace(/[$]/g,'').replace(/\b(?:us dollars?|dollars?|usd|bucks?)\b/g,' ').replace(/\s+/g,' ').trim();
 if(/^\d+(\.\d{1,2})?$/.test(s))return Number(s);
 const whole=new RegExp('^('+number+')$').exec(s);if(whole)return numeric(whole[1]);
 const pair=new RegExp('^('+number+') (?:and )?('+number+')(?: cents?)?$').exec(s);
 if(pair&&numeric(pair[2])<100)return numeric(pair[1])+numeric(pair[2])/100;
 return NaN;
}
export function parseCapture(raw,kind='shirt',target=''){
 const s=String(raw??'').trim().toLowerCase().replace(/\b(?:step|number) (?:seven|7)\b/g,'condition').replace(/\b(?:step|number) (?:eight|8)\b/g,'price').replace(/\b(?:step|number) (?:nine|9)\b/g,'shipping').replace(/\bplus\s+([^,;]+?)\s+shipping\b/g,', shipping $1');
 const rawMatches=[...s.matchAll(/\b(condition|price|shipping(?: fee)?|size)\b\s*[:=]?\s*|\b(pre[ -]?owned (?:very good|good|excellent|acceptable)|new (?:with tags?|without tags?|with defects?))\b/g)];
 const matches=rawMatches.filter((m,i)=>!(m[2]&&rawMatches[i-1]?.[1]==='condition'&&/^\s*(?:is|to)?\s*$/.test(s.slice(rawMatches[i-1].index+rawMatches[i-1][0].length,m.index))));
 if(!matches.length)return parseMeasurements(s,kind,target);
 const combined={}, before=s.slice(0,matches[0].index).replace(/[,;.\s]+$/,'').replace(/\band$/,'').trim();
 if(before){const p=parseMeasurements(before,kind,target);if(p.error)return p;Object.assign(combined,p.values);}
 for(let i=0;i<matches.length;i++){
   const m=matches[i], k=m[2]?'condition':m[1].startsWith('shipping')?'shipping':m[1]==='size'?'tag':m[1];
   const trailing=s.slice(m.index+m[0].length,matches[i+1]?.index??s.length).replace(/[;,\s]+$/,'').replace(/\band$/,'').trim().replace(/[.]$/,'').trim();
   if(k in combined)return {values:{},error:'Please give one value per field before applying.'};
   if(k==='condition'){
     if(m[2]&&trailing)return {values:{},error:'Say “price” and “shipping” before those values.'};
     const selected=conditions.find(([re])=>re.test(m[2]||trailing.replace(/^(?:is|to)\s+/,'')));
     if(!selected)return {values:{},error:'Use a condition like “pre-owned good” or “new with tags”.'};
     combined[k]=selected[1];
   }else if(k==='tag'){
     const sizes={'extra small':'XS','small':'S','medium':'M','large':'L','extra large':'XL','double extra large':'XXL'};
     const val=sizes[trailing]??trailing.toUpperCase();
     if(!/^(?:X{0,4}[SL]|M|[2-6]XL|\d{1,3})$/.test(val))return {values:{},error:'I couldn’t match the size. Try “size large” or type the tag size.'};
     combined[k]=val;
   }else{
     const n=money(trailing);
     if(!Number.isFinite(n)||n<(k==='price'?.01:0)||n>100000)return {values:{},error:'Say a USD amount, like “price thirteen fifty, shipping five”.'};
     combined[k]=n.toFixed(2);
   }
 }
 return {values:combined};
}
