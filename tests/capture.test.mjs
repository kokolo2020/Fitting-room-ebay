import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeListing,listingText,orderedPhotos,makeListingZip} from '../public/capture.js';
const example={kind:'shirt',brand:'Sample Brand',design:'Six-panel tee',tag:'L',color:'Off-white',condition:'Pre-owned: Good',origin:'Dominican Republic',length:'72',chest:'53',shoulders:'51',sleeve:'18',neck:'18',department:'Men',sizeType:'Regular',location:'Phnom Penh, Cambodia',postcode:'120407',locationConfirmed:true,price:13.5,shipping:5,quantity:1,destination:'United States',service:'Economy Shipping from outside US',handling:7,offers:true,autoAccept:'12',main:1,photos:[new Blob(['first'],{type:'image/png'}),new Blob(['second'],{type:'image/jpeg'})]};
test('prepares item facts, keeps origin separate, and checks required fields',()=>{
 const m=makeListing(example);assert.equal(m.title,'Sample Brand Six-panel tee Off-white Size L');assert.match(m.description,/Made in Dominican Republic/);assert.match(m.description,/Chest width \(pit to pit\): 53 cm/);assert.match(m.description,/Neck opening width: 18 cm/);assert.doesNotMatch(m.description,/Cambodia/);assert.deepEqual(m.readyIssues,[]);
 assert.ok(makeListing({...example,locationConfirmed:false}).readyIssues.includes('Confirm actual ship-from location'));
 assert.ok(makeListing({...example,autoAccept:15}).offerError);
 assert.match(listingText(example),/Ship from: Phnom Penh, Cambodia · 120407/);
 assert.match(listingText(example),/Buy It Now: \$13.50 USD · Quantity: 1/);
 assert.match(listingText(example),/\$5.00 buyer shipping/);
 assert.match(listingText(example),/Auto-accept: \$12.00/);
});
test('archive includes original bytes, metadata and cover first',async()=>{
 const b=Buffer.from(await (await makeListingZip(example)).arrayBuffer());assert.equal(b.readUInt32LE(0),0x04034b50);
 const entries={};let i=0;
 while(b.readUInt32LE(i)===0x04034b50){const size=b.readUInt32LE(i+18), n=b.readUInt16LE(i+26), name=b.toString('utf8',i+30,i+30+n);entries[name]=b.subarray(i+30+n,i+30+n+size);i+=30+n+size;}
 assert.deepEqual(JSON.parse(entries['listing.json'].toString()).photoFiles,['photos/01-cover.jpg','photos/02.png']);
 assert.equal(entries['photos/01-cover.jpg'].toString(),'second');
 assert.equal(entries['photos/02.png'].toString(),'first');
 assert.equal(await orderedPhotos(example.photos,99)[0].text(),'first');
});
