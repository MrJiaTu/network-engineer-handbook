# -*- coding: utf-8 -*-
import asyncio, json, os, subprocess, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from audio_scripts import AUDIO
import edge_tts
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=os.path.join(ROOT,'dist','audio'); os.makedirs(OUT,exist_ok=True)
VOICE='zh-CN-YunxiNeural'

def dur(path):
    try:
        r=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',path],capture_output=True,text=True)
        return round(float(r.stdout.strip()),1)
    except Exception as e:
        return 0

async def gen(ep):
    text=re.sub(r'\s+',' ',ep['script']).strip()
    path=os.path.join(OUT,ep['id']+'.mp3')
    for attempt in range(3):
        try:
            tts=edge_tts.Communicate(text,VOICE,rate='+6%',volume='+0%')
            await tts.save(path)
            if os.path.getsize(path)>10000: break
        except Exception as e:
            print('retry',ep['id'],attempt,e,flush=True)
            await asyncio.sleep(2)
    d=dur(path)
    print(ep['id'],os.path.getsize(path),d,'s',flush=True)
    return dict(id=ep['id'],title=ep['title'],subtitle=ep['subtitle'],points=ep['points'],file='audio/'+ep['id']+'.mp3',duration=d,chars=len(text),script=ep['script'].strip())

async def main():
    items=[]
    for ep in AUDIO:
        items.append(await gen(ep))
        await asyncio.sleep(0.5)
    json.dump({'meta':{'voice':'云希（男声）','rate':'+6%','note':'原创备考讲解，配套文字稿；可离线下载。'},'items':items},open(os.path.join(ROOT,'data','audio.json'),'w',encoding='utf-8',newline='\n'),ensure_ascii=False,indent=1)
    print('ALL DONE',sum(i['duration'] for i in items),'s')

asyncio.run(main())
