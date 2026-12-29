import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const source=readFileSync("docs/loader.js","utf8");
async function check(version,query=""){
 const notice={};let redirect,interval;
 await vm.runInNewContext(source,{URL,AbortSignal,performance,document:{currentScript:{dataset:{build:"1.2.1"}},getElementById:()=>notice},
 location:{href:"https://example.org/background.html?obrref=abc"+query,replace:u=>redirect=u},
 fetch:async()=>{if(!version)throw Error();return {json:async()=>({version})}},setInterval:f=>interval=f});
 return {redirect,notice,interval};
}
test("preserves room reference, avoids version loops and tolerates offline startup",async()=>{
 assert.equal((await check("1.2.10")).redirect,"https://example.org/background.html?obrref=abc&moonBuild=1.2.10");
 for(const v of [null,"1.2.1","1.1.2"])assert.equal((await check(v)).redirect,undefined);
 const stale=await check("1.2.2","&moonBuild=1.2.2");
 assert.equal(stale.redirect,undefined);
 assert.match(stale.notice.textContent,/1\.2\.2/);
});
