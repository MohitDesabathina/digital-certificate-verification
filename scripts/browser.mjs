import {launch} from '../src/http.ts';
import {mkdtempSync,writeFileSync} from 'node:fs';
const folder=mkdtempSync('.runtime/browser-');
console.log(folder);
const app=await launch(folder+'/local.sqlite',0,0);
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const exe=process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"C:/Program Files/Google/Chrome/Application/chrome.exe";
const chrome=spawn(exe,[
  '--headless','--disable-gpu','--no-first-run','--disable-background-networking','--disable-sync',
  '--remote-debugging-pipe','--user-data-dir='+resolve(folder+'/profile'),'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
let serial=0,buffer='';
const pending=new Map();
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data',chunk=>{
  buffer+=chunk;
  while(buffer.includes('\0')){
    const end=buffer.indexOf('\0');
    const packet=JSON.parse(buffer.slice(0,end));
    buffer=buffer.slice(end+1);
    const callback=pending.get(packet.id);
    if(callback)callback(packet);
  }
});
function send(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    const id=++serial;
    const timeout=setTimeout(()=>reject(Error('Timeout '+method)),8000);
    pending.set(id,packet=>{
      clearTimeout(timeout);
      pending.delete(id);
      if(packet.error)reject(Error(packet.error.message)); else resolve(packet.result);
    });
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const page=(method,params)=>send(method,params,sessionId);
  async function read(expression){
    const response=await page('Runtime.evaluate',{expression,returnByValue:true});
    return response.result.value;
  }
  async function waitFor(expression){
    for(let i=0;i<300;i++){
      if(await read(expression))return;
      await sleep(50);
    }
    throw Error('Timeout '+expression);
  }
  async function key(key,code){
    for(const type of ['keyDown','keyUp']){
      await page('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,
        ...(type==='keyDown'&&key==='Enter'?{text:'\r'}:{})});
    }
  }
  async function tab(selector){
    for(let n=0;n<16;n++){
      await key('Tab',9);
      if(await read('document.activeElement.matches('+JSON.stringify(selector)+')')){
        assert.ok(await read('parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2'),selector);
        return;
      }
    }
    throw Error('Unreachable '+selector);
  }

  async function theme(value){
    await page('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value}]});
    await sleep(100);
  }
  async function shot(name){
    const {data}=await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
    writeFileSync(folder+'/'+name+'.png',Buffer.from(data,'base64'));
  }
  const size=(width,height)=>page('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const go=url=>page('Page.navigate',{url});
  await size(1260,1110);
  await go(app.desk);
  await waitFor("document.querySelector('.issuer button')?.textContent==='Enable'");
  await tab('.issuer button');
  await key('Enter',13);
  await waitFor("document.querySelector('.issuer button')?.textContent==='Suspend'");
  await tab('form button');
  await key('Enter',13);
  await waitFor("document.querySelectorAll('.entry.Valid,.entry .Valid').length===3");
  for(const mode of ['light','dark']){await theme(mode);await shot('desk-'+mode);}
  await tab('.actions button');
  await key('Enter',13);
  await waitFor("document.querySelector('.share img')?.naturalWidth>0");
  const url=await read("document.querySelector('.share a').href");
  const selected=await read("document.querySelector('.entry[aria-pressed=true] span').firstChild.nodeValue");
  assert.ok(url.startsWith(app.verification+'/verify#'));
  await go(url);
  await waitFor("document.querySelector('.badge')?.textContent==='Valid'");
  assert.equal(await read('document.querySelectorAll("dd").length'),2);
  assert.equal(await read("document.body.textContent.includes('Learner')"),false);
  await size(390,844);
  assert.ok(await read('document.documentElement.scrollWidth<=390'));
  await shot('valid-mobile');
  await go(app.desk);
  await waitFor("document.querySelectorAll('.entry').length===3");
  await read("[...document.querySelectorAll('.entry')].find(b=>b.textContent.includes("+JSON.stringify(selected)+")).click()");
  await waitFor("!!document.querySelector('.actions .danger')");
  await read("document.querySelector('.actions .danger').click()");
  await waitFor("!!document.querySelector('.warning .danger')");
  await read("document.querySelector('.warning .danger').click()");
  await waitFor("document.querySelectorAll('.Revoked').length===1");
  await read("document.querySelectorAll('.filters button')[3].click()");
  assert.equal(await read("document.querySelectorAll('.entry').length"),1);
  assert.ok(await read("!document.querySelector('.actions .danger')"));
  await read("document.querySelector('input[type=search]').focus()");
  await page('Input.insertText',{text:'not-in-the-registry'});
  await waitFor("document.querySelectorAll('.entry').length===0");
  assert.ok(await read("document.documentElement.scrollWidth<=390"));
  await read("document.querySelector('.lower article button.quiet').click()");
  await waitFor("document.querySelectorAll('.entry').length===3");
  await shot('desk-mobile');
  await go(url);
  await waitFor("document.querySelector('.badge')?.textContent==='Revoked'");
  await theme('light');
  await shot('revoked-mobile');
  console.log('PASS keyboard registration, issuance and sharing, 3 diplomas, 2 disclosed fields, mobile, revocation');
} finally {
  try{await send('Browser.close');}finally{
    if(chrome.exitCode===null)chrome.kill();
    await app.close();
  }
}
