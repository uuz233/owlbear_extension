from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
import os
with sync_playwright() as pw, TemporaryDirectory() as td:
 ext=Path('desktop').absolute()
 c=pw.chromium.launch_persistent_context(td,ignore_default_args=['--disable-extensions'],executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-extensions-except='+str(ext),'--load-extension='+str(ext)])
 c.route('https://test.invalid/',lambda r:r.fulfill(path='tests/host.html'))
 c.route('https://uuz233.github.io/**',lambda r:r.fulfill(path='docs/'+r.request.url.split('?')[0].split('/')[-1]))
 p=c.new_page();p.on('pageerror',lambda e:print('ERROR',e));p.goto('https://test.invalid/')
 f=p.frames[2];p.wait_for_timeout(600);print(f.locator('body').inner_text(),p.evaluate('unknown'))
 f.fill('#sample','第一行\n第二行');f.click('#test');p.wait_for_timeout(500)
 assert p.evaluate("Object.values(local)[0].text.plainText")=='第一行\n第二行'
 assert p.evaluate("out.length")==0
 f.evaluate("location.reload()");p.wait_for_timeout(650)
 assert f.input_value('#sample')=='第一行\n第二行'
 f.click('#save');f.select_option('#maps','bb');f.eval_on_selector('#y','e=>e.value=25');f.click('#save');f.click('#demo');p.wait_for_timeout(800)
 assert p.evaluate("out.at(-1).t")=='第一行\n第二行'
 print(p.evaluate('out'));assert p.evaluate('Object.values(local).map(i=>i.position.y)')==[630,150]
 assert p.evaluate('Object.values(local).every(i=>i.disableHit&&i.text.style.fillOpacity===1)')
 f.click('#clear');p.wait_for_timeout(300);assert p.evaluate('Object.keys(local).length')==0
 print('maps passed')
 if os.getenv('MOCK_BRIDGE'):
  bg=p.frames[1]
  bg.evaluate("""()=>{window.chrome={runtime:{id:'mock',getURL:s=>'https://dm.invalid/'+s,onMessage:{addListener:f=>window.incoming=f},sendMessage:async d=>window.outgoing.push(d)}};window.outgoing=[]}""")
  bg.evaluate(Path('desktop/relay.js').read_text())
  d=c.new_page()
  c.route('https://dm.invalid/**',lambda r:r.fulfill(path='desktop/'+r.request.url.split('?')[0].split('/')[-1]))
  d.add_init_script("""window.chrome={runtime:{onMessage:{addListener:f=>window.incoming=f}},tabs:{sendMessage:async(tab,d)=>window.outgoing.push(d)}};window.outgoing=[]""")
  d.goto('https://dm.invalid/desk.html?tab=1')
  def flush():
   for msg in d.evaluate('outgoing.splice(0)'):
    bg.evaluate("m=>incoming(m,{id:'mock',url:'https://dm.invalid/desk.html?tab=1'},()=>{})",msg)
   p.wait_for_timeout(300)
   for msg in bg.evaluate('outgoing.splice(0)'):
    d.evaluate("m=>incoming(m,{tab:{id:1}})",msg)
  flush()
 else:
  w=c.service_workers[0];tab=w.evaluate('async()=> (await chrome.tabs.query({active:true}))[0].id')
  d=c.new_page();d.on('pageerror',lambda e:print('desk',e));d.goto(w.url.replace('worker.js','desk.html?tab='+str(tab)))
  def flush():pass
 d.wait_for_timeout(700);print(d.inner_text('#room'));assert 'sample' in d.inner_text('#room')
 d.fill('#custom','月夜');d.click('#once');flush();p.wait_for_timeout(550);assert p.evaluate('Object.values(local)[0].text.plainText')=='月夜'
 print('bridge passed', 'mock' if os.getenv('MOCK_BRIDGE') else 'native')
 c.close()
