"""End-to-end fixtures for offline checks and incremental AI translation, no external API."""
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from threading import Thread
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import i18n


class TranslationTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for name in [*i18n.Pipeline(ROOT).files,'tools/i18n.py']:
            dst = self.root/name
            dst.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(ROOT/name,dst)

    def run_cli(self, *args, ok=True, **env):
        result = subprocess.run([sys.executable,'tools/i18n.py',*args],cwd=self.root,
                                capture_output=True,text=True,env={**os.environ,**env})
        self.assertEqual(result.returncode==0,ok,result.stderr or result.stdout)
        return result.stdout if ok else result.stderr

    def change(self,file,before,after):
        path = self.root/file
        src = path.read_text()
        self.assertIn(before,src)
        path.write_text(src.replace(before,after,1))

    def edit_site(self, lang, key, text):
        path = self.root/'site/i18n.js'
        data = json.loads(path.read_text().split('=',1)[1].strip()[:-1])
        data[lang][key] = text
        path.write_text('const DICT = '+i18n.dump(data)+';\n')

    def test_incremental_translation(self):
        self.run_cli('check')
        site = self.root/'i18n/site.zh-CN.json'
        source = json.loads(site.read_text())
        source['stories'][0][0] = '墨爪在按键'
        site.write_text(i18n.dump(source))
        self.edit_site('en','navInstall','')
        self.assertIn('待翻译',self.run_cli('check',ok=False))
        pending = json.loads(self.run_cli('plan'))
        self.assertEqual(set(pending),{'site.stories.0.0','site.navInstall'})
        self.assertEqual(pending['site.navInstall']['languages'],['en'])
        requests = []

        class Provider(BaseHTTPRequestHandler):
            def do_POST(self):
                request = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                batch = json.loads(request['messages'][1]['content'])
                requests.append(batch)
                labels = {'en':'InkPaw types','zh-TW':'墨爪在按鍵','ja':'墨爪が打鍵中','ko':'InkPaw가 타이핑 중'}
                replies = {k:({'en':'Install'} if v['languages']==['en'] else labels)
                           for k,v in batch['items'].items()}
                response = {'choices':[{'message':{'content':json.dumps(replies)}}]}
                self.send_response(200)
                self.end_headers()
                self.wfile.write(json.dumps(response).encode())

        server = HTTPServer(('127.0.0.1',0),Provider)
        self.addCleanup(server.server_close)
        Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.shutdown)
        env = dict(INKPAW_I18N_URL=f'http://127.0.0.1:{server.server_port}/v1/chat/completions',
                   INKPAW_I18N_MODEL='fixture',INKPAW_I18N_KEY='')
        self.run_cli('translate',**env)
        self.run_cli('check')
        self.run_cli('translate',**env)
        self.assertEqual(len(requests),1)
        self.assertEqual(len(requests[0]['items']),2)
        self.assertEqual(set(requests[0]['glossary']),{'墨爪'})
        self.assertEqual(json.loads(self.run_cli('plan')),{})

    def test_import_and_stale_work(self):
        self.change('companion/web/settings.html','</body>','<button>试用桌搭</button></body>')
        plaza = self.root/'i18n/plaza.zh-CN.json'
        works = json.loads(plaza.read_text())
        works[0]['description'] = '下午茶'
        plaza.write_text(i18n.dump(works))
        pending = json.loads(self.run_cli('plan'))
        self.assertEqual(set(pending),{'catalog.试用桌搭','plaza.'+works[0]['code']+'.description'})
        for item in pending.values():
            item['translations'] = {l:'test '+l for l in item['languages']}
        path = self.root/'draft.json'
        path.write_text(json.dumps(pending))
        self.change('i18n/plaza.zh-CN.json','下午茶','晚餐')
        self.assertIn('已变化',self.run_cli('sync','--from-file',str(path),ok=False))
        self.change('i18n/plaza.zh-CN.json','晚餐','下午茶')
        self.run_cli('sync','--from-file',str(path))
        self.run_cli('check')
        self.assertIn('试用桌搭|test en|test ja|test zh-TW|test ko',(self.root/i18n.CATALOGS['catalog']).read_text())

    def test_reject_bad_translations_without_writes(self):
        self.change('i18n/desktop.zh-CN.json','[','["欢迎 {name}",')
        pending = json.loads(self.run_cli('plan'))
        outputs = ['site/i18n.js','site/index.html','plaza/index.json',*i18n.CATALOGS.values()]
        original = [(self.root/p).read_bytes() for p in outputs]
        for invalid in ['','Welcome','{name} {name}','{name}|x','{name} ${x}','{name} `','{name}\\n']:
            item = pending['catalog.欢迎 {name}']
            item['translations'] = {l:'Welcome {name}' for l in item['languages']}
            item['translations']['ko'] = invalid
            (self.root/'draft.json').write_text(json.dumps(pending))
            self.run_cli('sync','--from-file','draft.json',ok=False)
            self.assertEqual(original,[(self.root/p).read_bytes() for p in outputs])

    def test_desktop_build_and_extraction(self):
        self.change('site/index.html','data-t="brandName"','data-t="unknown"')
        self.run_cli('check','--desktop-only')
        with (self.root/'companion/web/care.js').open('a') as f:
            f.write("\nconst newLabel = /*i18n*/ '试试新布局';")
        with (self.root/'companion/mac/App.swift').open('a') as f:
            f.write('\nlet label = InkLanguage.text("打开新布局")')
        with (self.root/'companion/win/src/main.rs').open('a') as f:
            f.write('\nlet title = language::text(app, "打开新布局");')
        pending = json.loads(self.run_cli('plan','--desktop-only'))
        self.assertEqual(set(pending),{'catalog.试试新布局','catalog.打开新布局'})

    def test_runtime_contract(self):
        self.change('site/index.html','data-t="brandName"','data-t="unknown"')
        self.assertIn('unknown',self.run_cli('check',ok=False))
        self.change('site/index.html','data-t="unknown"','data-t="brandName"')
        self.edit_site('en','h1','<img src=x>')
        self.assertIn('标题',self.run_cli('check',ok=False))
        shutil.copyfile(ROOT/'site/i18n.js',self.root/'site/i18n.js')
        partners = self.root/i18n.CATALOGS['partners']
        text = partners.read_text()
        first = text.index('{action}') + len('{action}')
        partners.write_text(text[:first]+text[first:].replace('{action}','{name}',1))
        self.assertIn('占位符',self.run_cli('check',ok=False))

    def test_human_edits_and_glossary(self):
        self.edit_site('en','navInstall','Get InkPaw')
        path = self.root/'i18n/glossary.json'
        terms = json.loads(path.read_text())
        terms['海雾电台']['en'] = 'Harbor Radio'
        path.write_text(i18n.dump(terms))
        self.assertIn('未同步',self.run_cli('check',ok=False))
        self.run_cli('sync')
        self.run_cli('check')
        self.assertIn('Get InkPaw',(self.root/'site/i18n.js').read_text())
        for file in ('site/i18n.js',i18n.CATALOGS['catalog']):
            self.assertIn('Harbor Radio',(self.root/file).read_text())


if __name__=='__main__':
    unittest.main()
