import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCapture,parseMeasurements} from '../public/voice.js';
const shirt={length:72,chest:53,shoulders:51,sleeve:18,neck:18};
test('fixed order is independent of the old form field order',()=>{
 assert.deepEqual(parseMeasurements('72, 53, 51, 18, 18').values,shirt);
 assert.deepEqual(parseMeasurements('seventy two, fifty three, fifty one, eighteen, eighteen').values,shirt);
 assert.deepEqual(parseMeasurements('number two length 72 number three chest 53, number four 51, step five 18, number six 18').values,shirt);
 assert.deepEqual(parseMeasurements('length 72, chest 53, shoulder 51, sleeve 18, neck 18').values,shirt);
});
test('rejects ambiguity; supports correction and guided value',()=>{
 for(const s of ['72 53 51','length 72 chest 52 chest 53','length -72','chest 53 inches','length 350','72 53 51 18 18 random'])assert.ok(parseMeasurements(s).error,s);
 assert.deepEqual(parseMeasurements('change chest to 54').values,{chest:54});
 assert.deepEqual(parseMeasurements('fifty three','shirt','chest').values,{chest:53});
 assert.deepEqual(parseMeasurements('40 29 76 100 18','pants').values,{waist:40,rise:29,inseam:76,outseam:100,hem:18});
});
test('condition, price and shipping can follow the measurements',()=>{
 assert.deepEqual(parseCapture('72, 53, 51, 18, 18. Condition pre-owned good, price thirteen fifty, shipping five').values,{...shirt,condition:'Pre-owned: Good',price:'13.50',shipping:'5.00'});
 assert.deepEqual(parseCapture('condition new with tags, price 25 plus five dollars shipping, size large').values,{condition:'New with tags',price:'25.00',shipping:'5.00',tag:'L'});
 assert.deepEqual(parseCapture('number seven pre-owned good, number eight 13.50, number nine free').values,{condition:'Pre-owned: Good',price:'13.50',shipping:'0.00'});
 assert.ok(parseCapture('price 13.50 candy').error);
});
