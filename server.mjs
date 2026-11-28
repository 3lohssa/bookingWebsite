import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const methods=new Set(['insta','snap','whatsapp','gmail','discord','riot','phone number','your mom’s number','linkedin','spotify']);
export function validateBooking(value){
  const text=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  if(!value||!text(value.name,60)||!text(value.contact,200)||!methods.has(value.method)||typeof value.note!=='string'||value.note.length>500)throw Error('Please check your name, contact info, and note.');
  if(!Array.isArray(value.dates)||!value.dates.length||value.dates.length>93||new Set(value.dates).size!==value.dates.length)throw Error('Choose one or more different dates.');
  const now=new Date();const min=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-1)).toISOString().slice(0,10);
  const max=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+3,1)).toISOString().slice(0,10);
  const plans={};
  for(const day of value.dates){
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day<min||day>=max)throw Error('One of your dates is outside the available calendar.');
    const plan=value.plans?.[day];
    if(!plan||!text(plan.food,200)||!text(plan.activity,200)||plan.activity==='peg me (not available rn)')throw Error('Choose food and an activity for every day.');
    plans[day]={food:plan.food.trim(),activity:plan.activity.trim()};
  }
  return {name:value.name.trim(),contact:value.contact.trim(),method:value.method,note:value.note.trim(),dates:[...value.dates].sort(),plans};
}
export async function createApp({dataDir=resolve(process.env.DATA_DIR||resolve(root,'data')),adminToken=process.env.ADMIN_TOKEN,origin=process.env.PUBLIC_ORIGIN||'http://localhost:3000'}={}){
  if(!adminToken||adminToken.length<24)throw Error('Set ADMIN_TOKEN to a random secret of at least 24 characters in .env.');
  await mkdir(dataDir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(resolve(dataDir,'bookings.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, request_key TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL, payload TEXT NOT NULL)');
  const buckets=new Map();
  function rateLimit(key,limit){const now=Date.now();if(buckets.size>10000)for(const [k,b] of buckets)if(now>b.until)buckets.delete(k);let bucket=buckets.get(key);if(!bucket||now>bucket.until){bucket={count:0,until:now+600000};buckets.set(key,bucket)}return ++bucket.count<=limit}
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://script.google.com https://script.googleusercontent.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
    const authorized=()=>{const actual=Buffer.from(req.headers.authorization||'');const expected=Buffer.from('Bearer '+adminToken);return actual.length===expected.length&&timingSafeEqual(actual,expected)};
    try{
      const path=new URL(req.url,origin).pathname;
      if(path.startsWith('/api/admin/')){
        if(!rateLimit('auth:'+req.socket.remoteAddress,200))return json(429,{error:'Too many requests. Try again later.'});
        if(!authorized())return json(401,{error:'Incorrect admin password.'});
        if(req.method==='GET'&&path==='/api/admin/bookings'){
          const rows=db.prepare('SELECT id,created_at,status,payload FROM bookings ORDER BY created_at DESC').all();
          return json(200,{bookings:rows.map(row=>({id:row.id,createdAt:row.created_at,status:row.status,...JSON.parse(row.payload)}))});
        }
      }
      if(req.method==='POST'&&path==='/api/bookings'){
        if(req.headers.origin!==origin)return json(403,{error:'Please submit from the website.'});
        if(!(req.headers['content-type']||'').startsWith('application/json'))return json(415,{error:'JSON required.'});
        if(!rateLimit('submit:'+req.socket.remoteAddress,30))return json(429,{error:'Too many invitations. Try again later.'});
        const key=req.headers['idempotency-key'];if(typeof key!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(key))return json(400,{error:'Missing submission key. Refresh and try again.'});
        let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>65536)return json(413,{error:'Your invitation is too large.'})}
        let payload;try{payload=validateBooking(JSON.parse(raw))}catch(error){return json(400,{error:error.message})}
        const existing=db.prepare('SELECT id,payload FROM bookings WHERE request_key=?').get(key);
        if(existing){if(existing.payload!==JSON.stringify(payload))return json(409,{error:'This submission key has already been used.'});return json(200,{id:existing.id,status:'pending'})}
        const id=randomUUID();db.prepare('INSERT INTO bookings VALUES (?,?,?,?,?)').run(id,key,new Date().toISOString(),'pending',JSON.stringify(payload));
        return json(201,{id,status:'pending'});
      }
      if(req.method==='GET'){
        const files={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/config.js':['config.js','text/javascript'],'/app.js':['app.js','text/javascript'],'/admin':['admin.html','text/html'],'/admin.js':['admin.js','text/javascript']};
        const file=files[path];if(file){const content=await readFile(resolve(root,file[0]));res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'});return res.end(content)}
      }
      json(404,{error:'Not found.'});
    }catch{json(500,{error:'Unable to save your invitation right now. Please try again.'})}
  });
  server.on('close',()=>db.close());return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const server=await createApp();const port=Number(process.env.PORT||3000);
  server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`Website: ${process.env.PUBLIC_ORIGIN||'http://localhost:'+port}\nAdmin: /admin`));
}
