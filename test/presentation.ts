import assert from "node:assert/strict";
import test from "node:test";
import { id } from "ethers";
import { createRequire } from "node:module";
const jsQR:typeof import("jsqr").default=createRequire(import.meta.url)("jsqr");
import QRCode from "qrcode";
import { deploy } from "../src/chain.ts";
import { issueBatch, present, inspect, link, unpack } from "../src/presentation.ts";

const domain=id("synthetic-instance");
const example={recipient:"Learner 014",award:"Applied design",year:"2026",grade:"Merit"};

test("selective disclosure, independent salts and contract-bound proof",async t=>{
  const {chain,accounts,contract,as}=await deploy();
  t.after(()=>chain.close());
  const issuer=accounts[1];
  const batch=issueBatch(domain,issuer.address,[example,{...example,recipient:"Learner 015"}]);
  const [a,b]=batch;
  assert.notEqual(a.claims[1].salt,b.claims[1].salt);
  const p=present(a,["award"]);
  const json=JSON.stringify(p);
  for(const secret of [example.recipient,example.grade,example.year,a.claims[0].salt])
    assert.ok(!json.includes(secret));
  assert.throws(()=>present(a,[]));
  assert.throws(()=>present(a,["year","year"]));
  assert.throws(()=>issueBatch(domain,issuer.address,[example,example]));
  assert.throws(()=>issueBatch(domain,issuer.address,[]));
  assert.throws(()=>issueBatch(domain,issuer.address,[{...example,year:"19XX"}]));
  assert.throws(()=>inspect(p,id("other-instance")));
  assert.throws(()=>inspect({...p,claims:[]},domain));
  assert.throws(()=>inspect({...p,claims:p.claims.concat(p.claims)},domain));
  assert.throws(()=>inspect({...p,claims:[{...p.claims[0],value:"Changed"}]},domain));
  assert.throws(()=>inspect({...p,claims:[{...p.claims[0],salt:id("fake")}]},domain));
  assert.throws(()=>inspect({...p,claims:[b.claims[1]]},domain));
  assert.throws(()=>inspect({...p,root:id("other-root")},domain));
  assert.throws(()=>inspect({...p,issuer:accounts[2].address},domain));
  const credential=inspect(p,domain);
  const read=()=>contract.status(p.issuer,p.root,credential,p.proof);
  assert.equal(await read(),0n);
  await (await contract.setIssuer(issuer.address,true)).wait();
  await (await as(issuer).issue(p.root)).wait();
  assert.equal(await read(),1n);
  await (await as(issuer).revoke(p.root,credential,p.proof)).wait();
  assert.equal(await read(),3n);
});

test("real QR round trip for a credential from a 100-record batch",()=>{
  const issuer="0x1111111111111111111111111111111111111111";
  const records=issueBatch(domain,issuer,Array.from({length:100},(_,i)=>({...example,recipient:"Learner "+i})));
  const p=present(records[53],["award","year"]);
  const url=link(p,"http://127.0.0.1:8741");
  assert.equal(new URL(url).search,"");
  const {modules}=QRCode.create(url,{errorCorrectionLevel:"M"});
  const width=(modules.size+8)*5;
  const pixels=new Uint8ClampedArray(width*width*4).fill(255);
  for(let y=0;y<modules.size;y++)for(let x=0;x<modules.size;x++){
    if(!modules.get(y,x)) continue;
    for(let j=0;j<5;j++)for(let i=0;i<5;i++){
      const start=(((y+4)*5+j)*width+(x+4)*5+i)*4;
      pixels.fill(0,start,start+3);
    }
  }
  const result=jsQR(pixels,width,width);
  assert.equal(result?.data,url);
  const recovered=unpack(new URL(result!.data).hash.slice(1));
  assert.deepEqual(recovered,p);
  assert.equal(inspect(recovered,domain),inspect(records[53],domain));
  assert.throws(()=>unpack("not a certificate"));
  assert.throws(()=>unpack("A".repeat(5000)));
});
