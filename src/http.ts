import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import QRCode from "qrcode";
import { openStore } from "./store.ts";
import { keys, link, present, unpack } from "./presentation.ts";

export const campuses=["Northbridge Institute","Lakeside Polytechnic"];
const html=readFileSync("ui/index.html");
export async function launch(path:string,deskPort=8741,verifyPort=8742){
  const store=await openStore(path);
  const servers:ReturnType<typeof createServer>[]=[];
  let verification="";
  async function listen(port:number,desk:boolean){
    const server=createServer(async(req,res)=>{
      res.setHeader("Cache-Control","no-store");
      res.setHeader("Referrer-Policy","no-referrer");
      res.setHeader("X-Content-Type-Options","nosniff");
      res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      function json(status:number,data:unknown){
        res.writeHead(status,{"Content-Type":"application/json"});
        res.end(JSON.stringify(data));
      }
      try{
        const host="127.0.0.1:"+req.socket.localPort;
        if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=="http://"+host))
          return json(403,{error:"Use the local address."});
        const url=req.url;
        if(req.method==="GET" && (url===(desk?"/":"/verify") || url==="/app.js" || url==="/style.css")){
          const type=url==="/app.js"?"text/javascript":url==="/style.css"?"text/css":"text/html";
          const data=url==="/app.js"?readFileSync(".runtime/app.js"):url==="/style.css"?readFileSync("ui/style.css"):html;
          res.writeHead(200,{"Content-Type":type+"; charset=utf-8"});
          return res.end(data);
        }
        if(req.method!=="POST" || !url || !(desk?["/state","/write","/present"]:["/check"]).includes(url))
          return json(404,{error:"Unknown operation."});
        if(req.headers["x-diploma"]!=="local")return json(403,{error:"Local intent required."});
        if(req.headers["content-type"]!=="application/json")return json(415,{error:"Expected JSON."});
        let bytes=0;
        const parts:Buffer[]=[];
        for await(const part of req){
          bytes+=part.length;
          if(bytes>49152)return json(413,{error:"Request too large."});
          parts.push(part);
        }
        const body=JSON.parse(Buffer.concat(parts).toString());
        if(!desk){
          const p=unpack(body.code);
          const status=await store.verify(p);
          const issuer=(await store.issuers()).find(i=>i.address===p.issuer);
          if(!issuer || status==="Unknown")throw Error();
          return json(200,{status,issuer:campuses[issuer.id-1],address:p.issuer,root:p.root,
            fields:p.claims.map(({key,value})=>({key,value}))});
        }
        if(url==="/write"){
          const receipt=await store.write(body.request,body.command);
          return json(200,receipt);
        }
        if(url==="/present"){
          const record=store.list().find(p=>p.serial===body.serial);
          if(!record)throw Error();
          const address=link(present(record,body.fields),verification);
          return json(200,{address,qr:await QRCode.toDataURL(address,{margin:4,width:640,errorCorrectionLevel:"M"})});
        }
        const {issuers,records}=await store.desk();
        json(200,{issuers:issuers.map(i=>({...i,name:campuses[i.id-1]})),records,keys,verification});
      } catch {
        json(422,{error:desk?"Could not complete this action. Check the issuer and input, then refresh.":"Cannot verify this presentation. Check the link and local registry."});
      }
    });
    server.requestTimeout=10000;
    server.headersTimeout=8000;
    await new Promise<void>((resolve,reject)=>{
      server.once("error",reject);
      server.listen(port,"127.0.0.1",()=>{server.off("error",reject);resolve();});
    });
    servers.push(server);
    return "http://127.0.0.1:"+(server.address() as AddressInfo).port;
  }
  async function close(){
    await Promise.all(servers.map(server=>new Promise<void>(r=>server.close(()=>r()))));
    await store.close();
  }
  try{
    verification=await listen(verifyPort,false);
    const desk=await listen(deskPort,true);
    return {desk,verification,close};
  }catch(error){await close();throw error;}
}
