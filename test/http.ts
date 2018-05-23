import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync,mkdtempSync } from "node:fs";
import { launch } from "../src/http.ts";
test("separate verification origin, disclosure boundaries, HTTP restart and revocation",async()=>{
  mkdirSync(".runtime",{recursive:true});
  const path=mkdtempSync(".runtime/api-")+"/registry.sqlite";
  let app=await launch(path,0,0);
  const request=async(base:string,route:string,data:unknown={},status=200,headers:Record<string,string>={})=>{
    const response=await fetch(base+route,{method:"POST",headers:{"Content-Type":"application/json","X-Diploma":"local",...headers},body:JSON.stringify(data)});
    assert.equal(response.status,status);
    return response.json() as Promise<any>;
  };
  try{
    await request(app.verification,"/state",{},404);
    await request(app.verification,"/write",{},404);
    await request(app.desk,"/write",{},403,{Origin:app.verification});
    await request(app.desk,"/state",{},403,{"X-Diploma":""});
    await request(app.desk,"/write",{},415,{"Content-Type":"text/plain"});
    await request(app.desk,"/write","a".repeat(50000),413);
    await request(app.desk,"/write",{request:"admin-first",command:{type:"register",issuer:1,enabled:true}});
    const records=[{recipient:"Learner 17",award:"Robotics",year:"2026",grade:"Distinction"}];
    const {serials}=await request(app.desk,"/write",{request:"issue-first",command:{type:"issue",issuer:1,records}});
    const desk=()=>request(app.desk,"/state");
    assert.equal((await desk()).records[0].status,"Valid");
    assert.equal((await desk()).records[0].status,"Valid");
    for(const enabled of [false,true]){
      await request(app.desk,"/write",{request:"toggle-"+String(enabled),command:{type:"register",issuer:1,enabled}});
      const view=await desk();
      assert.equal(view.issuers[0].active,enabled);
      assert.equal(view.records[0].status,enabled?"Valid":"Suspended");
    }
    const {address,qr}=await request(app.desk,"/present",{serial:serials[0],fields:["award"]});
    assert.match(qr,/^data:image\/png/);
    const code=new URL(address).hash.slice(1);
    const checked=await request(app.verification,"/check",{code});
    assert.equal(checked.status,"Valid");
    assert.deepEqual(checked.fields,[{key:"award",value:"Robotics"}]);
    assert.ok(!JSON.stringify(checked).includes("Learner 17"));
    await request(app.verification,"/check",{code:"invalid"},422);
    await app.close();
    app=await launch(path,0,0);
    assert.equal((await request(app.verification,"/check",{code})).status,"Valid");
    await request(app.desk,"/write",{request:"revoke-first",command:{type:"revoke",serial:serials[0]}});
    assert.equal((await request(app.verification,"/check",{code})).status,"Revoked");
    assert.equal((await desk()).records[0].status,"Revoked");
  }finally{await app.close();}
});
