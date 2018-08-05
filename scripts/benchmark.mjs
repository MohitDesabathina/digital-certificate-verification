import {launch} from '../src/http.ts';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {cpus,totalmem,release,platform} from 'node:os';
import assert from 'node:assert/strict';
mkdirSync('.runtime',{recursive:true});
const dir=mkdtempSync('.runtime/bench-');
console.log(dir);
const app=await launch(dir+'/local.sqlite',0,0);
const output={utc:new Date().toISOString(),cpu:cpus()[0].model,threads:cpus().length,
  totalBytes:totalmem(),platform:platform(),os:release(),node:process.version,results:{}};
async function post(origin,route,body){
  const response=await fetch(origin+route,{method:'POST',headers:{'X-Diploma':'local','Content-Type':'application/json'},
    body:JSON.stringify(body)});
  assert.equal(response.status,200);
  return response.json();
}
function save(key,ms,gas=[]){
  const sorted=ms.toSorted((a,b)=>a-b);
  const pct=p=>sorted[Math.ceil(p*sorted.length/100)-1];
  const summary={count:ms.length,p50:pct(50),p95:pct(95),p99:pct(99)};
  if(gas.length) Object.assign(summary,{minGas:Math.min(...gas),maxGas:Math.max(...gas)});
  console.log(key,JSON.stringify(summary));
  output.results[key]={...summary,ms,gas};
}
try {
  await post(app.desk,'/write',{request:'admin-benchmark',command:{type:'register',issuer:1,enabled:true}});
  const serials=[];
  for(const size of [1,10,100]){
    const ms=[],gas=[];
    for(let sample=0;sample<10;sample++){
      const records=Array.from({length:size},(_,i)=>({recipient:['Sample',size,sample,i].join('-'),
        award:'Robotics',year:'2026',grade:'Pass'}));
      const start=performance.now();
      const result=await post(app.desk,'/write',{request:'sample-'+size+'-'+sample,command:{type:'issue',issuer:1,records}});
      ms.push(performance.now()-start);
      assert.equal(result.serials.length,size);
      gas.push(Number(result.gas));
      serials.push(result.serials.at(-1));
    }
    save('batch'+size,ms,gas);
  }
  const codes=[];
  for(const serial of serials){
    const shared=await post(app.desk,'/present',{serial,fields:['year','award']});
    codes.push(new URL(shared.address).hash.slice(1));
  }
  const ms=[];
  for(let i=0;i<500;i++){
    const start=performance.now();
    const result=await post(app.verification,'/check',{code:codes[i%codes.length]});
    ms.push(performance.now()-start);
    assert.equal(result.status,'Valid');
    assert.equal(result.fields.length,2);
  }
  save('verify',ms);
  writeFileSync(dir+'/samples.json',JSON.stringify(output,null,2)+'\n');
  assert.ok(output.results.verify.p95<250);
} finally {await app.close();}
