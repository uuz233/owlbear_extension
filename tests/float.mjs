import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
test('mixed map modes, cue deduplication, fade and clear',async()=>{
 const src=readFileSync('src/background.js','utf8');
 const local=new Map(), maps=['a','b'].map(id=>({id,type:'IMAGE',layer:'MAP',visible:true}));
 let time=0,seq=0;
 function buildText(){
   const i={id:++seq,text:{style:{}}};
   return new Proxy({}, {get:(_,k)=>k==='build'?()=>i:function(v){i[k]=v;return this}});
 }
 const scene={items:{getItems:f=>maps.filter(f),getItemBounds:()=>({min:{x:0,y:0},width:1000,height:800})},
 local:{addItems:a=>a.forEach(i=>local.set(i.id,structuredClone(i))),
 deleteItems:a=>a.forEach(id=>local.delete(id)),updateItems:(a,f)=>f(a.map(id=>local.get(id)))}};
 const ctx=vm.createContext({O:{scene},buildText,performance:{now:()=>time},setTimeout:()=>1,clearTimeout(){},report:s=>{throw Error(s)}});
 const run=s=>vm.runInContext(s,ctx);
 run('let ready=true,last="",expiry,version=0,queue=Promise.resolve(),tag="test",anchors={};'+src.slice(src.indexOf('const faces'),src.indexOf('function closeAudio')));
 run('anchors.a={on:true,size:2.5,x:50,y:85};anchors.b={...anchors.a,mode:"float",face:"serif"}');
 const advance=async t=>{time=t;await run('queue');await run('tick()')};
 await run('show("第一句",1);queue');await advance(400);
 const [a,b]=[...local.values()];
 assert.equal(a.layer,'TEXT');assert.equal(a.text.style.fillOpacity,1);
 assert.equal(b.layer,'PROP');assert.equal(b.fontFamily,'serif');
 const y=b.position.y,alpha=b.text.style.fillOpacity;
 await advance(1300);assert.ok(b.position.y<y && b.text.style.fillOpacity>alpha);
 await run('show("第一句",1);queue');assert.equal(seq,2);
 await run('show("第二句",2);queue');assert.equal(local.size,3);
 await advance(2200);assert.ok(b.text.style.fillOpacity<.5);
 assert.notEqual([...local.values()].at(-1).position.x,b.position.x);
 await advance(3200);assert.equal(local.size,2);
 await run('show("",3);queue');assert.equal(local.size,0);
});
