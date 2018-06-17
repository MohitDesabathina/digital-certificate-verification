import {createRoot} from "react-dom/client";
import {useEffect,useRef,useState} from "react";
import type {Field,Diploma} from "../src/presentation.ts";

type Issuer={name:string,id:number,address:string,active:boolean};
type RecordRow=Diploma & {issuer:string,serial:string,status:string,root:string};
type State={issuers:Issuer[],records:RecordRow[],keys:Field[],verification:string};
type Answer={status:string,issuer:string,address:string,root:string,fields:{key:Field,value:string}[]};
const labels={recipient:"Recipient",award:"Qualification",year:"Award year",grade:"Grade"};
const short=(s:string)=>s.slice(0,8)+"…"+s.slice(-5);
async function call<T>(url:string,data:unknown={}):Promise<T>{
  const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","X-Diploma":"local"},
    body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
  const json=await res.json();
  if(!res.ok)throw Error(json.error);
  return json;
}
function Badge({status}:{status:string}){
  return <span className={"badge "+status}>{status}</span>;
}

function Check(){
  const [input,setInput]=useState(location.hash.slice(1));
  const [answer,setAnswer]=useState<Answer>();
  const [notice,setNotice]=useState("");
  const token=useRef(0);
  async function verify(value:string){
    const id=++token.current;
    setAnswer(undefined);
    setNotice("Checking registry…");
    try{
      const code=value.trim().split("#").at(-1);
      const result=await call<Answer>("/check",{code});
      if(id===token.current){setAnswer(result);setNotice("");}
    }catch{if(id===token.current)setNotice("Unable to verify. Check the presentation and local registry.");}
  }
  useEffect(()=>{
    function load(){
      const value=location.hash.slice(1);
      setInput(value);
      if(value)void verify(value);
      else{token.current++;setAnswer(undefined);setNotice("");}
    }
    load();
    window.addEventListener("hashchange",load);
    return ()=>window.removeEventListener("hashchange",load);
  },[]);
  return <main className="check">
    <div className="kicker">PUBLIC VERIFIER</div><h1>Check a diploma</h1>
    <p>Check the fields shared with you against this local registry.</p>
    <form onSubmit={e=>{e.preventDefault();void verify(input);}}>
      <label>Presentation link or code<input required value={input} autoComplete="off" onChange={e=>{
        token.current++;setInput(e.target.value);setAnswer(undefined);setNotice("");
      }}/></label><button>Verify again</button>
    </form>
    <div role="status">{notice}</div>
    {answer&&<article aria-live="polite">
      <Badge status={answer.status}/><h2>{answer.issuer}</h2>
      <p>{answer.status==="Valid"?"The disclosed fields match an active credential.":"Do not accept this credential."}</p>
      <dl>{answer.fields.map(({key,value})=><div key={key}><dt>{labels[key]}</dt><dd>{value}</dd></div>)}</dl>
      <details><summary>Registry evidence</summary><p>Issuer</p><code>{answer.address}</code><p>Batch root</p><code>{answer.root}</code></details>
    </article>}
    <small>Synthetic credentials only. Status is a snapshot. Check again before relying on it.</small>
  </main>;
}

function Desk(){
  const [state,setState]=useState<State>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("Loading local chain…");
  const [selected,setSelected]=useState("");
  const [fields,setFields]=useState<Field[]>(["award","year"]);
  const [share,setShare]=useState<{qr:string,address:string}>();
  const [confirm,setConfirm]=useState("");
  const [pending,setPending]=useState<string>(()=>sessionStorage.getItem("folio.pending")||"");
  const [issuer,setIssuer]=useState(1);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("");
  const terms=query.trim().toLowerCase().split(/\s+/);
  const matching=state?.records.filter(r=>{
    const campus=state.issuers.find(i=>i.address===r.issuer)?.name;
    const text=[r.recipient,r.award,r.year,r.serial,campus,r.root].join(" ").toLowerCase();
    return terms.every(term=>text.includes(term));
  })??[];
  const visible=matching.filter(r=>!filter||r.status===filter);
  const record=visible.find(r=>r.serial===selected);
  function select(serial:string){
    setSelected(serial);setShare(undefined);setConfirm("");setFields(["award","year"]);
  }
  async function refresh(message=""){
    setState(await call<State>("/state"));
    setNotice(message);
  }
  useEffect(()=>{refresh().catch(()=>setNotice("Registry unavailable. Reload to try again."));},[]);
  async function send(command?:unknown){
    const value=command?JSON.stringify({request:crypto.randomUUID(),command}):pending;
    setBusy(true);
    setShare(undefined);
    setConfirm("");
    setNotice("Writing to the local chain…");
    try{
      sessionStorage.setItem("folio.pending",value);
      setPending(value);
      const payload=JSON.parse(value);
      const result=await call<{gas:string,serials:string[]}>("/write",payload);
      sessionStorage.removeItem("folio.pending");
      setPending("");
      if(result.serials.length){
        setFilter("");setQuery("");select(result.serials[0]);
      }
      await refresh("Recorded · "+Number(result.gas).toLocaleString()+" gas");
    }catch{
      setNotice("Could not confirm the update. Retry the same request or refresh the registry.");
    }finally{setBusy(false);}
  }
  async function generate(){
    setBusy(true);setShare(undefined);
    try{
      setShare(await call<{qr:string,address:string}>("/present",{serial:selected,fields}));
      setNotice("Presentation ready. Only checked fields are included.");
    }catch{setNotice("Could not generate a link. Try fewer fields.");}
    finally{setBusy(false);}
  }
  const active=state?.issuers.find(i=>i.id===issuer)?.active;
  return <main>
    <div className="kicker">ISSUER DESK</div>
    <div className="between"><h1>Diploma registry</h1>
    {state&&<a href={state.verification+"/verify"} target="_blank" rel="noreferrer">Open verifier ↗</a>}</div>
    <p>Manage synthetic awards and share a verifiable selection of fields.</p>
    <div role="status">{notice}</div>
    {pending&&!busy&&<div className="actions"><button onClick={()=>send()}>Retry same request</button>
      <button className="quiet" onClick={()=>{sessionStorage.removeItem("folio.pending");setPending("");location.reload();}}>Refresh registry</button></div>}
    {state&&<fieldset disabled={busy||!!pending}>
      <section className="columns">
        <article><h2>Issuer access</h2>
          {state.issuers.map(i=><div key={i.id} className="issuer between">
            <div><b>{i.name}</b><small>{i.active?"Active":"Inactive"} · {short(i.address)}</small></div>
            <button className="quiet" onClick={()=>send({type:"register",issuer:i.id,enabled:!i.active})}>
              {i.active?"Suspend":"Enable"}</button>
          </div>)}
        </article>
        <article><h2>Issue a batch</h2>
          <form onSubmit={e=>{
            e.preventDefault();
            const form=new FormData(e.currentTarget);
            const count=Number(form.get("count"));
            const group=crypto.randomUUID().slice(0,6).toUpperCase();
            const records=Array.from({length:count},(_,i)=>({
              recipient:"Learner "+group+"-"+String(i+1).padStart(2,"0"),award:form.get("award"),year:"2026",
              grade:["Merit","Distinction","Pass"][i%3]}));
            void send({type:"issue",issuer,records});
          }}>
            <label>Institution<select value={issuer} onChange={e=>setIssuer(Number(e.target.value))}>
              {state.issuers.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
            <div className="pair">
              <label>Qualification<select name="award"><option>Applied design</option><option>Robotics</option><option>Data systems</option></select></label>
              <label>Diplomas<input name="count" required type="number" min="1" max="100" defaultValue="3"/></label>
            </div>
            <button disabled={!active}>Issue batch</button>
            {!active&&<small>Enable this issuer to start.</small>}
          </form>
        </article>
      </section>
      <section className="columns lower">
        <article><h2>Credentials <span>{state.records.length}</span></h2>
          {!state.records.length&&<p>Issued diplomas will appear here.</p>}
          {!!state.records.length&&<>
            <label>Find diplomas
              <input type="search" maxLength={120} placeholder="Recipient, award, campus or batch"
                value={query} onChange={e=>{select("");setQuery(e.target.value);}}/>
            </label>
            <div className="filters" role="group" aria-label="Credential status">
              {["","Valid","Suspended","Revoked","Unknown"].map(status=>{
                const count=status?matching.filter(r=>r.status===status).length:matching.length;
                if(status==="Unknown"&&!count&&filter!==status)return null;
                return <button key={status} aria-pressed={filter===status}
                  onClick={()=>{select("");setFilter(status);}}>{status||"All"} · {count}</button>;
              })}
            </div>
            <small aria-live="polite">{visible.length} of {state.records.length} credentials shown</small>
            {!visible.length&&<button className="quiet" onClick={()=>{select("");setQuery("");setFilter("");}}>
              Clear search and filters</button>}
          </>}
          <div className="list">{visible.map(r=><button key={r.serial} className="entry between" aria-pressed={selected===r.serial}
            onClick={()=>select(r.serial)}>
            <span>{r.recipient}<small>{r.award} · {r.year}</small></span><Badge status={r.status}/>
          </button>)}</div>
        </article>
        <article><h2>Share selected fields</h2>
          {!record?<p>Select a diploma to prepare a presentation.</p>:<>
            <small>{state.issuers.find(i=>i.address===record.issuer)?.name} · Batch {short(record.root)}</small>
            {record.status!=="Valid"&&<p role="note">Current status is {record.status}.
              Sharing a link will show this status to the verifier.</p>}
            {state.keys.map(key=><label className="choice" key={key}><input type="checkbox" checked={fields.includes(key)}
              onChange={e=>{setShare(undefined);setFields(e.target.checked?[...fields,key]:fields.filter(f=>f!==key));}}/>
              {labels[key]} <b>{record[key]}</b></label>)}
            <div className="actions"><button disabled={!fields.length} onClick={generate}>Create QR link</button>
              {record.status!=="Revoked"&&<button className="danger" onClick={()=>setConfirm(selected)}>Revoke</button>}</div>
            {confirm===selected&&<div className="warning"><p>Revoke {record.recipient} permanently?</p>
              <button className="danger" onClick={()=>send({type:"revoke",serial:selected})}>Confirm revocation</button>
              <button className="quiet" onClick={()=>setConfirm("")}>Cancel</button></div>}
            {share&&<div className="share"><img src={share.qr} alt="QR code for the selected diploma fields"/>
              <a href={share.address} target="_blank" rel="noreferrer">Verify shared fields ↗</a>
              <small>Works on this computer. Anyone with this link can read the selected fields.</small>
            </div>}
          </>}
        </article>
      </section>
    </fieldset>}
  </main>;
}

createRoot(document.getElementById("app")!).render(<>
  <header><strong>◈ &nbsp; Folio</strong><span>Hardhat · Local demonstration</span></header>
  {location.pathname==="/verify"?<Check/>:<Desk/>}
</>);
