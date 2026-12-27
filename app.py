"""本機網頁：打字 -> 湯校長的聲音馬上播放。

  python app.py                  會自動打開瀏覽器 http://127.0.0.1:8766
  python app.py 8801 --no-browser  換埠號、不自動開瀏覽器
只聽本機（127.0.0.1），不連網路，也不存任何文字或錄音。Mac / Windows / Ubuntu 都一樣。
"""
import argparse, json, sys, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from tts_core import TangTTS, to_wav_bytes, STYLE_INFO

_ap = argparse.ArgumentParser(); _ap.add_argument('port', nargs='?', type=int, default=8766)
_ap.add_argument('--no-browser', action='store_true', help='不要自動開瀏覽器')
ARGS = _ap.parse_args(); PORT = ARGS.port
print('載入模型中…', flush=True); t0 = time.time()
tts = TangTTS()
STYLES = [s for s in STYLE_INFO if s in tts.meta['styles']]
print(f'完成（{time.time() - t0:.1f} 秒）。請開 http://127.0.0.1:{PORT}', flush=True)

PRESETS = ['大家好，我是長庚大學校長湯明哲，很高興見到大家。', '您好，歡迎來到長庚大學。', '請問今天有什麼我可以幫忙的地方嗎？',
           '長庚大學是一個以學生為中心的研究型大學。', '我們特別強調跨領域的學習。', '我現在是用人工智慧合成的聲音跟您說話。',
           '謝謝您今天特地來到長庚大學，祝您參觀愉快。']

PAGE = r"""<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>湯校長語音</title><style>
:root{--bg:#faf7f2;--fg:#2b2620;--muted:#7a6f63;--card:#fff;--line:#e6dfd4;--accent:#b5653b}
@media (prefers-color-scheme:dark){:root{--bg:#1d1a17;--fg:#eee6dc;--muted:#a99c8d;--card:#27231f;--line:#3a342d;--accent:#e08a5a}}
body{background:var(--bg);color:var(--fg);font:17px/1.6 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;margin:0;padding:24px 16px}
main{max-width:720px;margin:auto}h1{font-size:22px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 18px}
textarea{width:100%;box-sizing:border-box;height:120px;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--fg)}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:12px 0}
button{font:inherit;padding:8px 16px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);cursor:pointer}
button.go{background:var(--accent);color:#fff;border:none;padding:10px 26px}
label.st{border:1px solid var(--line);border-radius:10px;padding:6px 12px;cursor:pointer;background:var(--card)}
label.st:has(input:checked){border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.presets button{font-size:15px;text-align:left}#info{color:var(--muted);font-size:14px}
</style></head><body><main>
<h1>湯校長語音</h1><p class="sub">輸入文字，按「說話」或 ⌘/Ctrl+Enter，就會用湯校長的聲音播放（AI 合成）。</p>
<textarea id="t">大家好，我是長庚大學校長湯明哲，很高興見到大家。</textarea>
<div class="row" id="styles">__STYLES__</div>
<div class="row">語速 <input type="range" id="sp" min="0.8" max="1.15" step="0.05" value="0.95"><span id="spv">0.95</span>
<button class="go" id="go">說話</button><span id="info"></span></div>
<div class="row presets">__PRESETS__</div>
<audio id="au"></audio></main><script>
const $=s=>document.querySelector(s);$('#sp').oninput=()=>$('#spv').textContent=$('#sp').value;
let token=0;
const split=t=>t.split(/(?<=[。！？!?\n])/).map(s=>s.trim()).filter(Boolean);
function getPart(text,st,sp){return fetch('/tts',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({text,style:st,speed:sp})}).then(async r=>{if(!r.ok)throw new Error(await r.text());return r.blob().then(b=>{b.cached=r.headers.get('X-Cached')>0;return b})})}
function play(b,my){return new Promise(res=>{const a=$('#au');if(my!==token)return res();a.src=URL.createObjectURL(b);
  a.onended=res;a.onerror=res;a.play().catch(res)})}
async function speak(text){text=text||$('#t').value;const parts=split(text);if(!parts.length)return;
 const my=++token,st=document.querySelector('input[name=st]:checked').value,sp=+$('#sp').value,t0=performance.now();
 $('#au').pause();$('#info').textContent='生成中…';
 try{let next=getPart(parts[0],st,sp);
  for(let i=0;i<parts.length;i++){const b=await next;if(my!==token)return;
   if(i+1<parts.length)next=getPart(parts[i+1],st,sp);      // 邊播這句、邊生成下一句
   if(i===0)$('#info').textContent='開始播放：'+((performance.now()-t0)/1000).toFixed(2)+' 秒（共 '+parts.length+' 句）'+(b.cached?'・預錄版':'');
   await play(b,my)}
 }catch(e){$('#info').textContent='錯誤：'+e.message}}
$('#go').onclick=()=>speak();$('#t').onkeydown=e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();speak()}};
document.querySelectorAll('.presets button').forEach(b=>b.onclick=()=>{$('#t').value=b.textContent;speak(b.textContent)});
</script></body></html>"""


def page():
    st = ''.join(f'<label class="st"><input type="radio" name="st" value="{s}"{" checked" if s == "A" else ""}> {s}・{STYLE_INFO[s]}</label>'
                 for i, s in enumerate(STYLES))
    pr = ''.join(f'<button>{p}</button>' for p in PRESETS)
    return PAGE.replace('__STYLES__', st).replace('__PRESETS__', pr).encode('utf-8')


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass          # 不記錄任何內容

    def do_GET(self):
        body = page(); self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body)))
        self.end_headers(); self.wfile.write(body)

    def do_POST(self):
        if self.path != '/tts' or self.headers.get('Host', '').split(':')[0] not in ('127.0.0.1', 'localhost'):
            self.send_error(403); return
        try:
            req = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
            text = str(req.get('text', ''))[:2000]
            y, sr = tts.synth(text, style=req.get('style', 'A'), speed=float(req.get('speed', 0.95)))
            body = to_wav_bytes(y, sr); cached = tts.last_cached
        except Exception as e:
            msg = str(e).encode('utf-8'); self.send_response(500); self.send_header('Content-Length', str(len(msg)))
            self.end_headers(); self.wfile.write(msg); return
        self.send_response(200); self.send_header('Content-Type', 'audio/wav'); self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Audio-Sec', f'{len(y) / sr:.1f}'); self.send_header('X-Cached', str(cached))
        self.end_headers(); self.wfile.write(body)


try:
    server = ThreadingHTTPServer(('127.0.0.1', PORT), H)
except OSError:
    print(f'埠號 {PORT} 已被占用（可能已經開著一個）。請改用：python app.py {PORT + 1}', flush=True); sys.exit(1)
print('關閉這個視窗（或按 Ctrl+C）就會停止。', flush=True)
if not ARGS.no_browser:
    threading.Timer(0.8, lambda: webbrowser.open(f'http://127.0.0.1:{PORT}')).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
