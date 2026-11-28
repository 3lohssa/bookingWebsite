import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from './server.mjs';

test('invitations are durable, private, validated, and idempotent',async()=>{
  const dataDir=await mkdtemp(join(tmpdir(),'invitations-test-'));
  const adminToken='test-admin-secret-32-characters-long';
  const origin='http://localhost:3000';let server;
  const start=async()=>{server=await createApp({dataDir,adminToken,origin});server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port};
  let base=await start();
  const day=new Date().toISOString().slice(0,10);
  const payload={name:'Test <script>',contact:'test-account',method:'insta',note:'A test invitation',dates:[day],plans:{[day]:{food:'sushi',activity:'hike'}}};
  const send=(value=payload,extra={})=>fetch(base+'/api/bookings',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Idempotency-Key':'test-request-key-12345',...extra},body:JSON.stringify(value)});
  const list=()=>fetch(base+'/api/admin/bookings',{headers:{Authorization:'Bearer '+adminToken}});
  try{
    assert.equal((await fetch(base+'/api/admin/bookings')).status,401);
    assert.equal((await fetch(base+'/data/bookings.sqlite')).status,404);
    assert.equal((await send(payload,{Origin:'https://other.example'})).status,403);
    assert.equal((await send({...payload,plans:{}})).status,400);
    assert.equal((await send({...payload,dates:['2026-02-30']})).status,400);
    const first=await send();assert.equal(first.status,201);const receipt=await first.json();assert.deepEqual(Object.keys(receipt).sort(),['id','status']);
    assert.equal((await send()).status,200);
    assert.equal((await send({...payload,name:'Different person'})).status,409);
    const data=await (await list()).json();assert.equal(data.bookings.length,1);assert.equal(data.bookings[0].status,'pending');assert.equal(data.bookings[0].plans[day].food,'sushi');
    await new Promise(r=>server.close(r));base=await start();
    const persisted=await (await list()).json();assert.equal(persisted.bookings.length,1);assert.equal(persisted.bookings[0].id,receipt.id);
  }finally{await new Promise(r=>server.close(r));await rm(dataDir,{recursive:true,force:true})}
});
