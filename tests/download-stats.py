"""Offline cases for gateway transfer accounting and release aggregation."""
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
import json
stats = runpy.run_path(str(Path(__file__).resolve().parents[1]/'tools/download-stats.py'))
name = 'InkPaw-1.0.4-mac.zip'
known = {(name, 701)}
line = f'"GET /downloads/{name} HTTP/2.0" 200 701 "https://inkpaw.wgpstudio.site/" "Mozilla/5.0"'
assert stats['classify'](line, known) == 'website'
assert stats['classify'](line.replace('Mozilla', 'Sparkle'), known) == 'updater'
assert stats['classify'](line.replace('https://inkpaw.wgpstudio.site/', '-'), known) == 'other'
for old, new in [('GET','HEAD'),('200','206'),('200','404'),('701','415'),(name,'SHA256SUMS'),
                 ('Mozilla','curl'),('Mozilla','HeadlessChrome'),('Mozilla','Googlebot')]:
    assert stats['classify'](line.replace(old,new), known) is None
def feed(n):
    return [dict(draft=False, prerelease=False, assets=[
        dict(state='uploaded', name='InkPaw-macOS.zip', id=11, download_count=n),
        dict(state='uploaded', name='latest.json', id=12, download_count=1000),
        dict(state='uploaded', name='InkPaw-Windows-x64-setup.exe.sig', id=13, download_count=1000)
    ]), dict(draft=True, prerelease=False), dict(draft=False, prerelease=True)]
a = stats['github']({},{},lambda *_:(feed(95),False))
assert a == {'11':95}
assert stats['github'](a,{},lambda *_:(None,False)) == a
assert stats['github'](a,{},lambda i,_:(None,True) if i==1 else (feed(97),False)) == {'11':97}
for n in (95,85):
    assert stats['github'](a,{},lambda *_:(feed(n),False)) == a
state = dict(server=dict(website=3,updater=1),github=a)
assert stats['public_count'](state) == {'total':None}
state['github']=stats['github'](a,{},lambda *_:(feed(96),False))
assert stats['public_count'](state) == {'total':100}
with TemporaryDirectory() as tmp:
    base=Path(tmp)
    dest=base/'sites/inkpaw/downloads'
    dest.mkdir(parents=True)
    (base/'releases/inkpaw').mkdir(parents=True)
    (dest/name).write_bytes(bytes(701))
    assert stats['sizes'](base)==known
    run=stats['run']
    from types import SimpleNamespace
    run.__globals__.update(transfers=lambda *_:state['server'],time=SimpleNamespace(time=lambda:800))
    run.__globals__['github']=lambda prev,tags:stats['github'](prev,tags,lambda *_:(feed(96),False))
    run(base,base)
    run(base,base)
    assert json.loads((dest.parent/stats['PUBLIC']).read_text())=={'total':100}
print('PASS full downloads, metadata & QA exclusion, deduplication, threshold, private state')
