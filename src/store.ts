import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { deploy } from "./chain.ts";
import { issueBatch, inspect, keys } from "./presentation.ts";
import type { Diploma, Presentation } from "./presentation.ts";

type Command =
  | {type:"register",issuer:number,enabled:boolean}
  | {type:"issue",issuer:number,records:readonly Diploma[]}
  | {type:"revoke",serial:string};
type Event={command:Command,documents:Presentation[]};
type Machine=Awaited<ReturnType<typeof deploy>>;
type Result={gas:string,serials:string[]};

function requireValid(condition:unknown): asserts condition {
  if(!condition) throw Error("Invalid registry data");
}
function validate(c:Command) {
  requireValid(c && typeof c==="object");
  if(c.type==="revoke"){
    requireValid(Object.keys(c).length===2 && typeof c.serial==="string" && /^0x[0-9a-f]{64}$/.test(c.serial));
    return;
  }
  requireValid(Object.keys(c).length===3 && (c.issuer===1 || c.issuer===2));
  if(c.type==="register") requireValid(typeof c.enabled==="boolean");
  else requireValid(c.type==="issue" && Array.isArray(c.records) && c.records.length>=1 && c.records.length<=100);
}
function checksum(previous:string,key:string,payload:string){
  return createHash("sha256").update(JSON.stringify([previous,key,payload])).digest("hex");
}

export async function openStore(path:string){
  const db=new DatabaseSync(path,{timeout:1200});
  let machine:Machine|undefined;
  try {
    db.exec("PRAGMA synchronous=FULL; BEGIN IMMEDIATE");
    const version=db.prepare("PRAGMA user_version").get()!.user_version;
    const app=db.prepare("PRAGMA application_id").get()!.application_id;
    if(version===0 && app===0 && !db.prepare("SELECT 1 FROM sqlite_master").get()){
      db.exec(`CREATE TABLE registry(singleton INTEGER PRIMARY KEY CHECK(singleton=1),domain TEXT NOT NULL,
        height INTEGER NOT NULL,head TEXT NOT NULL) STRICT;
        CREATE TABLE journal(seq INTEGER PRIMARY KEY,request TEXT UNIQUE NOT NULL,payload TEXT NOT NULL,
        digest TEXT NOT NULL,receipt TEXT NOT NULL) STRICT;
        PRAGMA application_id=1145655372; PRAGMA user_version=1`);
      const domain="0x"+randomBytes(32).toString("hex");
      db.prepare("INSERT INTO registry VALUES(1,?,0,?)").run(domain,domain);
    } else {
      requireValid(version===1 && app===1145655372);
    }
    requireValid(db.prepare("PRAGMA quick_check").get()!.quick_check==="ok");
    const read=db.prepare("SELECT domain,height,head FROM registry WHERE singleton=1");
    const meta=read.get()!;
    const domain=String(meta.domain);
    requireValid(/^0x[a-f0-9]{64}$/.test(domain));
    const docs=new Map<string,Presentation>();
    let head=domain,height=0,closed=false;
    function current(){
      const row=read.get();
      requireValid(!closed && row?.domain===domain && row.head===head && row.height===height);
    }
    function save(event:Event){
      for(const p of event.documents) docs.set(p.serial,p);
    }
    async function apply(event:Event){
      const {command:c,documents}=event;
      const {accounts,as,contract}=machine!;
      validate(c);
      if(c.type!=="issue") requireValid(documents.length===0);
      if(c.type==="register") return contract.setIssuer(accounts[c.issuer].address,c.enabled);
      if(c.type==="revoke"){
        const p=docs.get(c.serial);
        requireValid(p);
        const signer=accounts.slice(1,3).find(a=>a.address===p.issuer);
        requireValid(signer);
        return as(signer).revoke(p.root,inspect(p,domain),p.proof);
      }
      const signer=accounts[c.issuer];
      requireValid(documents.length===c.records.length);
      const batch=new Set<string>();
      for(const [i,p] of documents.entries()){
        inspect(p,domain);
        requireValid(p.issuer===signer.address && p.root===documents[0].root &&
          !docs.has(p.serial) && !batch.has(p.serial) && p.claims.length===keys.length &&
          p.claims.every((claim,j)=>claim.key===keys[j] && claim.value===c.records[i][claim.key]));
        batch.add(p.serial);
      }
      return as(signer).issue(documents[0].root);
    }
    async function replay(){
      machine=await deploy();
      docs.clear();
      head=domain;
      height=0;
      for(const row of db.prepare("SELECT * FROM journal ORDER BY seq").iterate()){
        const payload=String(row.payload);
        requireValid(row.seq===height+1 && row.digest===checksum(head,String(row.request),payload));
        const event:Event=JSON.parse(payload);
        const tx=await apply(event);
        const receipt=await tx.wait();
        const result={gas:String(receipt.gasUsed),serials:event.documents.map(p=>p.serial)};
        requireValid(row.receipt===JSON.stringify(result));
        save(event);
        head=String(row.digest);
        height++;
      }
      current();
    }
    await replay();
    db.exec("COMMIT");
    let tail=Promise.resolve();
    function serialize<T>(fn:()=>Promise<T>):Promise<T>{
      const next=tail.then(fn);
      tail=next.then(()=>{},()=>{});
      return next;
    }
    async function readIssuers(){
        current();
        const {accounts,contract}=machine!;
        return Promise.all(accounts.slice(1,3).map(async({address},i)=>({
          id:i+1,address,active:Boolean(await contract.active(address))
        })));
    }
    async function verifyPresentation(p:Presentation){
        current();
        const leaf=inspect(p,domain);
        const state=Number(await machine!.contract.status(p.issuer,p.root,leaf,p.proof));
        current();
        return ["Unknown","Valid","Suspended","Revoked"][state] ?? "Unknown";
    }
    async function readDesk(){
      const issuers=await readIssuers();
      const records=[];
      for(const p of [...docs.values()].reverse()){
        records.push({serial:p.serial,root:p.root,issuer:p.issuer,status:await verifyPresentation(p),
          ...Object.fromEntries(p.claims.map(c=>[c.key,c.value]))});
      }
      current();
      return {issuers,records};
    }
    let deskCache:{revision:string,data:Awaited<ReturnType<typeof readDesk>>}|undefined;
    return {
      list(){current();return structuredClone([...docs.values()]);},
      issuers(){return serialize(readIssuers);},
      verify(p:Presentation){return serialize(()=>verifyPresentation(p));},
      // Only cache the issuer view. Keep the full read in one queue slot so
      // suspension or revocation cannot interleave with individual rows.
      desk(){return serialize(async()=>{
        current();
        if(!deskCache || deskCache.revision!==head){
          deskCache={revision:head,data:await readDesk()};
        }
        return structuredClone(deskCache.data);
      });},
      write(key:string,command:Command):Promise<Result>{
        const c=structuredClone(command);
        return serialize(async()=>{
          requireValid(typeof key==="string" && /^[a-zA-Z0-9_-]{8,80}$/.test(key));
          validate(c);
          db.exec("BEGIN IMMEDIATE");
          let applied=false;
          try{
            current();
            const old=db.prepare("SELECT payload,receipt FROM journal WHERE request=?").get(key);
            if(old){
              requireValid(JSON.stringify(JSON.parse(String(old.payload)).command)===JSON.stringify(c));
              db.exec("COMMIT");
              return JSON.parse(String(old.receipt)) as Result;
            }
            const documents=c.type==="issue" ? issueBatch(domain,machine!.accounts[c.issuer].address,[...c.records]) : [];
            const event={command:c,documents};
            const payload=JSON.stringify(event);
            const digest=checksum(head,key,payload);
            const tx=await apply(event);
            applied=true;
            const receipt=await tx.wait();
            const result={gas:String(receipt.gasUsed),serials:documents.map(p=>p.serial)};
            db.prepare("INSERT INTO journal VALUES(?,?,?,?,?)").run(height+1,key,payload,digest,JSON.stringify(result));
            db.prepare("UPDATE registry SET height=?,head=? WHERE singleton=1").run(height+1,digest);
            db.exec("COMMIT");
            height++;
            head=digest;
            save(event);
            return result;
          }catch(error){
            if(db.isTransaction) db.exec("ROLLBACK");
            // The failed transaction may have mined locally. Rebuild only from durable events.
            if(applied){
              try{await machine!.chain.close();await replay();}
              catch(recovery){closed=true;throw recovery;}
            }
            throw error;
          }
        });
      },
      close(){return serialize(async()=>{
        closed=true;
        db.close();
        await machine!.chain.close();
      });}
    };
  } catch(error){
    if(db.isTransaction) db.exec("ROLLBACK");
    db.close();
    if(machine) await (machine as Machine).chain.close();
    throw error;
  }
}
