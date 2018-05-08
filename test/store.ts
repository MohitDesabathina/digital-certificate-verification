import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { openStore } from "../src/store.ts";
import { present } from "../src/presentation.ts";

function fixture(){
  mkdirSync(".runtime",{recursive:true});
  return mkdtempSync(".runtime/store-")+"/test.sqlite";
}
const row={recipient:"Learner 011",award:"Data modeling",year:"2026",grade:"Merit"};
const grant={type:"register",issuer:1,enabled:true} as const;
const batch={type:"issue",issuer:1,records:[row]} as const;
test("journal replays registration, batch and revocation with stable proofs",async()=>{
  const path=fixture();
  let s=await openStore(path);
  try {
    await assert.rejects(s.write("issue-000",batch));
    await s.write("grant-001",grant);
    const [a,b]=await Promise.all([s.write("issue-001",batch),s.write("issue-001",batch)]);
    assert.deepEqual(a,b);
    assert.equal(s.list().length,1);
    await assert.rejects(s.write("issue-001",grant));
    const p=present(s.list()[0],["year"]);
    assert.equal(await s.verify(p),"Valid");
    await s.close();
    s=await openStore(path);
    assert.equal(await s.verify(p),"Valid");
    await s.write("disable-1",{...grant,enabled:false});
    assert.equal(await s.verify(p),"Suspended");
    await s.write("revoke-01",{type:"revoke",serial:p.serial});
    await s.close();
    s=await openStore(path);
    assert.equal(await s.verify(p),"Revoked");
    assert.deepEqual(await s.write("issue-001",batch),a);
    assert.equal(s.list().length,1);
  } finally {await s.close();}
});

test("failed journal insertion rolls back simulated chain state",async()=>{
  const path=fixture();
  const s=await openStore(path);
  const db=new DatabaseSync(path);
  try {
    db.exec("CREATE TRIGGER fault BEFORE INSERT ON journal BEGIN SELECT RAISE(ABORT,'injected'); END");
    await assert.rejects(s.write("grant-002",grant),/injected/);
    assert.equal((await s.issuers())[0].active,false);
    assert.equal(db.prepare("SELECT count(*) AS n FROM journal").get()?.n,0);
  } finally {db.close();await s.close();}
});

test("corrupt or future journals never become new blank registries",async()=>{
  for(const kind of ["corrupt","newer","foreign"]){
    const path=fixture();
    if(kind==="corrupt")writeFileSync(path,"invalid data".repeat(1024));
    else{
      const db=new DatabaseSync(path);
      db.exec(kind==="newer"?"PRAGMA user_version=400":"CREATE TABLE foreign_data(value TEXT)");
      db.close();
    }
    const bytes=readFileSync(path);
    await assert.rejects(openStore(path));
    assert.deepEqual(readFileSync(path),bytes);
  }
});
