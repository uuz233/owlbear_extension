from playwright.sync_api import sync_playwright
import os
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 p=b.new_page()
 p.goto('about:blank')
 p.add_script_tag(content=Path('src/rtc.js').read_text().replace('export ',''))
 print(p.evaluate("""async()=>{
 const a=peer(),b=peer(),stream=new AudioContext().createMediaStreamDestination().stream
 a.addTrack(stream.getAudioTracks()[0],stream)
 let received=false
 b.ontrack=e=>received=e.track.kind==='audio'
 const offer=await gather(a,await a.createOffer())
 await b.setRemoteDescription(offer)
 const answer=await gather(b,await b.createAnswer())
 await a.setRemoteDescription(answer)
 await new Promise(r=>setTimeout(r,800))
 const result=[a.connectionState,b.connectionState,received,offer.sdp.length]
 a.close();b.close()
 if(!received)throw Error('no audio track')
 return result
 }"""))
 b.close()
