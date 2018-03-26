import { randomBytes } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { AbiCoder, getAddress, keccak256, ZeroAddress } from "ethers";

export const keys=["recipient","award","year","grade"] as const;
export type Field=typeof keys[number];
export type Diploma=Record<Field,string>;
type Claim={key:Field,value:string,salt:string,proof:string[]};
export type Presentation={
  version:1,domain:string,issuer:string,serial:string,fields:string,
  root:string,proof:string[],claims:Claim[]
};
const fieldTypes=["string","string","bytes32"];
const batchTypes=["address","bytes32"];
const nonce=()=>"0x"+randomBytes(32).toString("hex");
function check(condition:unknown):asserts condition {
  if(!condition) throw Error("Invalid credential or disclosure");
}
function shape(item:unknown,required:readonly string[]){
  check(item && typeof item==="object" && !Array.isArray(item));
  check(Object.keys(item).length===required.length && required.every(k=>Object.hasOwn(item,k)));
}
function digest(value:unknown){
  check(typeof value==="string" && /^0x[a-f0-9]{64}$/.test(value));
}
function field(key:Field,value:string){
  check(keys.includes(key) && typeof value==="string" && value===value.trim() &&
    value.length>0 && Buffer.byteLength(value)<=80 && value.isWellFormed() &&
    !/[\p{Cc}\p{Cf}]/u.test(value));
  if(key==="year") check(/^(19|20)\d{2}$/.test(value));
}
function commitment(p:Pick<Presentation,"domain"|"serial"|"fields">){
  return keccak256(AbiCoder.defaultAbiCoder().encode(
    ["bytes32","bytes32","bytes32"],[p.domain,p.serial,p.fields]));
}

export function issueBatch(domain:string,issuer:string,records:Diploma[]):Presentation[]{
  digest(domain);
  check(getAddress(issuer)===issuer && issuer!==ZeroAddress);
  check(Array.isArray(records) && records.length>0 && records.length<=100);
  const seen=new Set<string>();
  const prepared=records.map(record=>{
    shape(record,keys);
    const values=keys.map(key=>{
      field(key,record[key]);
      return [key,record[key],nonce()];
    });
    const canonical=JSON.stringify(keys.map(key=>record[key].normalize("NFC")));
    check(!seen.has(canonical));
    seen.add(canonical);
    const fields=StandardMerkleTree.of(values,fieldTypes);
    const claims=keys.map((key,i)=>({key,value:record[key],salt:values[i][2],proof:fields.getProof(i)}));
    return {version:1 as const,issuer,domain,serial:nonce(),fields:fields.root,claims};
  });
  const batch=StandardMerkleTree.of(prepared.map(p=>[issuer,commitment(p)]),batchTypes);
  return prepared.map((p,i)=>({...p,root:batch.root,proof:batch.getProof(i)}));
}

export function inspect(p:Presentation,domain:string):string {
  shape(p,["version","domain","issuer","serial","fields","root","proof","claims"]);
  check(p.version===1 && p.domain===domain && typeof p.issuer==="string" &&
    getAddress(p.issuer)===p.issuer && p.issuer!==ZeroAddress);
  [domain,p.serial,p.fields,p.root].forEach(digest);
  check(Array.isArray(p.proof) && p.proof.length<=7);
  p.proof.forEach(digest);
  check(Array.isArray(p.claims) && p.claims.length>0 && p.claims.length<=keys.length);
  const seen=new Set<Field>();
  for(const c of p.claims){
    shape(c,["key","value","salt","proof"]);
    field(c.key,c.value);
    check(!seen.has(c.key));
    seen.add(c.key);
    digest(c.salt);
    check(Array.isArray(c.proof) && c.proof.length===2);
    c.proof.forEach(digest);
    check(StandardMerkleTree.verify(p.fields,fieldTypes,[c.key,c.value,c.salt],c.proof));
  }
  const leaf=commitment(p);
  check(StandardMerkleTree.verify(p.root,batchTypes,[p.issuer,leaf],p.proof));
  return leaf;
}

export function present(record:Presentation,selected:Field[]):Presentation {
  check(Array.isArray(selected) && new Set(selected).size===selected.length);
  const claims=record.claims.filter(c=>selected.includes(c.key));
  check(claims.length===selected.length && claims.length>0);
  return {...record,claims};
}
export function link(p:Presentation,origin:string){
  const code=deflateRawSync(JSON.stringify(p)).toString("base64url");
  check(code.length<=2100);
  return origin+"/verify#"+code;
}
export function unpack(code:string):Presentation {
  check(typeof code==="string" && code.length<=2100 && /^[A-Za-z0-9_-]+$/.test(code));
  const raw=inflateRawSync(Buffer.from(code,"base64url"),{maxOutputLength:8192});
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
}
