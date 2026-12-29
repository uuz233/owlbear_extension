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
   return new Proxy({}, {get:(_,k)=>k==='build'?()=>i:function(v){if(k==="plainText")i.text.plainText=v;else i[k]=v;return this}});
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
 const long="这是一句很长的测试文本".repeat(5);
 ctx.long=long;
 const card=run('place({min:{x:0,y:0},width:1000,height:800},anchors.b,long,1)');
 assert.equal(card.item.fontSize,25);
 assert.ok(card.item.text.plainText.includes("\n"));
 assert.equal(card.item.text.plainText.replaceAll("\n",""),long);
 assert.equal(run('wrap("one two three",5).lines.join("|")'),"one two|three");
 assert.equal(a.layer,'TEXT');assert.equal(a.text.style.fillOpacity,1);
 assert.equal(b.layer,'PROP');assert.equal(b.fontFamily,'serif');
 const y=b.position.y;
 await advance(1300);assert.ok(b.position.y===y && b.text.plainText==='第一句');
 await run('show("第一句",1);queue');assert.equal(seq,3);
 await run('show("第二句",2);queue');assert.equal(local.size,3);
 await advance(1340);assert.equal([...local.values()].at(-1).text.plainText,"第二句");assert.ok([...local.values()].at(-1).text.style.fillOpacity<.1);
 await advance(2200);assert.equal(b.text.plainText,"第一句");assert.ok(b.text.style.fillOpacity<.5);
 assert.notEqual([...local.values()].at(-1).position.x,b.position.x);
 await advance(3200);assert.equal(local.size,2);
 await run('show("",3,true);queue');assert.equal(local.size,0);
});
test('echo keeps glyph positions and handles CJK and emoji',()=>{
 const src=readFileSync('src/background.js','utf8');
 const buildText=()=>new Proxy({},{get:(t,k)=>k==='build'?()=>t:function(v){t[k]=v;return this}});
 const ctx=vm.createContext({buildText,tag:"test"});
 const rows=vm.runInContext(src.slice(src.indexOf('const faces'),src.indexOf('function enqueue'))+
 'place({width:1000,height:800,min:{x:0,y:0}},{mode:"echo",size:2.5,x:50,y:20},"风🌙AB",1)',ctx);
 assert.deepEqual(Array.from(rows,r=>r.delay),[0,150,300]);
 assert.ok(rows.every(r=>r.item.layer==="PROP"&&Math.abs(r.item.rotation)<=5));
 assert.ok(rows[0].item.position.x<rows[1].item.position.x);
});
test('English reveals whole words and Chinese keeps grapheme timing',()=>{
 const src=readFileSync('src/background.js','utf8');
 const buildText=()=>new Proxy({},{get:(t,k)=>k==='build'?()=>t:function(v){t[k]=v;return this}});
 let calls=0;
 const document={createElement:()=>({getContext:()=>({measureText:g=>{calls++;return {width:g==='m'?90:50}}})})};
 const ctx=vm.createContext({buildText,document,tag:"test"});
 const layout=vm.runInContext(src.slice(src.indexOf('const faces'),src.indexOf('function enqueue'))+
 'line=>echo({width:1000,height:800,min:{x:0,y:0}},{size:4,x:50,y:20},line,1)',ctx);
 const mixed=layout("夜风 don't turn-back, now!");
 assert.deepEqual(Array.from(mixed,r=>r.item.plainText),["夜","风","don't","turn-back,","now!"]);
 assert.deepEqual(Array.from(mixed,r=>r.delay),[0,150,300,540,780]);
 const rows=layout("mini ".repeat(16));
 assert.equal(calls,4);
 assert.ok(rows.every(r=>r.item.fontSize===40&&r.item.plainText==="mini"));
 assert.equal(rows.length,16);
});
