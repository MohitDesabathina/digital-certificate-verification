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

