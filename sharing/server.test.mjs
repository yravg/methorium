import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from './server.mjs';
import { once } from 'node:events';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('tailnet identity, role boundaries, feedback privacy, persistence and revocation',async t=>{
 const owner='owner@example.org',login='user@example.org',other='review@example.org',host='test.local';
 const dir=mkdtempSync(join(tmpdir(),'methorium-'));
 let server;
 async function start(){server=app({host,owner,root:'dist',store:join(dir,'test.sqlite')}).listen(0,'127.0.0.1');await once(server,'listening');}
 await start();t.after(()=>{server.close();rmSync(dir,{recursive:true});});
 const request=async(user,path,body,origin='https://test.local')=>{
  const {request}=await import('node:http');return new Promise((resolve,reject)=>{
  const r=request({hostname:'127.0.0.1',port:server.address().port,path,method:body?'POST':'GET',headers:{host,origin,'content-type':'application/json','tailscale-user-login':user}},res=>{let data='';res.on('data',c=>data+=c);res.on('end',()=>resolve([res.statusCode,data]));});r.on('error',reject);r.end(JSON.stringify(body));});
 };
 const check=async(code,...args)=>{const [status,data]=await request(...args);assert.equal(status,code,args[1]);return data;};
 await check(403,'','/');await check(403,login,'/assets/test.js');await check(403,login,'/');
 const grant={login,role:'Engineer'};
 await check(403,owner,'/api/people',grant,'https://untrusted.invalid');
 await check(400,owner,'/api/people',{login:owner,role:'Remove'});
 await check(200,owner,'/api/people',grant);await check(200,owner,'/api/people',{...grant,login:other});
 await check(403,login,'/api/people');await check(403,login,'/api/people',{login,role:'Reviewer'});
 await check(200,login,'/api/feedback',{kind:'Issue',message:'Check load',author:owner});
 await check(400,login,'/api/feedback',{kind:'Issue',message:' '});
 await check(403,login,'/api/resolve',{id:1,resolved:true});
 assert.equal(await check(200,other,'/api/feedback'),'[]');
 await check(200,owner,'/api/people',{login:other,role:'Reviewer'});
 await check(200,other,'/api/resolve',{id:1,resolved:true});
 await new Promise(r=>server.close(r));await start();
 const [note]=JSON.parse(await check(200,login,'/api/feedback'));assert.equal(note.author,login);assert.equal(note.resolved,1);
 await check(200,owner,'/api/people',{login,role:'Remove'});await check(403,login,'/api/feedback');
});
