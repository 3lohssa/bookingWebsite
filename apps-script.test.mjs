import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

test('Apps Script saves multi-day plans privately and safely, and deduplicates retries',async()=>{
  const rows=[Array(11).fill('header')];let held=false;
  const sheet={getLastRow:()=>rows.length,getRange:(row,col,height,width)=>({
    setValues:values=>{rows[row-1]=values[0]},
    getValues:()=>rows.slice(row-1,row-1+height).map(r=>r.slice(col-1,col-1+width)),
    createTextFinder:key=>({matchEntireCell(){return this},useRegularExpression(){return this},findNext(){const i=rows.findIndex((r,index)=>index>0&&r[1]===key);return i<0?null:{getRow:()=>i+1}}})
  })};
  const context=vm.createContext({
    console,
    PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'private-sheet-id'})},
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush:()=>{}},
    LockService:{getScriptLock:()=>({tryLock:()=>{held=true;return true},hasLock:()=>held,releaseLock:()=>{held=false}})},
    CacheService:{getScriptCache:()=>({get:()=>null,put:()=>{}})},
    Utilities:{DigestAlgorithm:{SHA_256:0},Charset:{UTF_8:0},computeDigest:(_,s)=>[...createHash('sha256').update(s).digest()],getUuid:()=> 'receipt-id'},
    ContentService:{MimeType:{JSON:0},createTextOutput:value=>({value,setMimeType(){return this}})}
  });
  vm.runInContext(await readFile(new URL('./apps-script/Code.gs',import.meta.url),'utf8'),context);
  const today=new Date().toISOString().slice(0,10),tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
  const booking={name:'=IMPORTXML("bad")',contact:'@test',method:'insta',note:'hello',dates:[today,tomorrow],plans:{[today]:{food:'sushi',activity:'hike'},[tomorrow]:{food:'pizza',activity:'cuddle'}}};
  const send=(b=booking)=>{context.event={postData:{contents:JSON.stringify({requestKey:'request-key-123456',booking:b})}};return JSON.parse(vm.runInContext('doPost(event).value',context))};
  const first=send();assert.equal(first.ok,true);assert.equal(rows.length,2);assert.equal(rows[1][4],'pending');assert.equal(rows[1][5],"'=IMPORTXML(\"bad\")");assert(rows[1][7].includes('sushi'));assert(rows[1][7].includes('pizza'));
  assert.equal(send().id,first.id);assert.equal(rows.length,2);
  assert.equal(send({...booking,name:'Another person'}).ok,false);
  assert.equal(send({...booking,plans:{}}).ok,false);
  assert.equal(send({...booking,dates:['2026-02-30']}).ok,false);
  assert.equal(held,false);
  const publicGet=JSON.parse(vm.runInContext('doGet().value',context));assert.equal(publicGet.ok,true);assert(!JSON.stringify(publicGet).includes('private-sheet-id'));assert(!JSON.stringify(publicGet).includes('@test'));
});
