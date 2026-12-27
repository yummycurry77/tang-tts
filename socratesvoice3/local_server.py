"""Serve the local site and Tang TTS from one loopback origin."""
import argparse
import base64
import json
import math
import mimetypes
from pathlib import Path
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))

# Python's platform MIME database may map JavaScript ES modules to text/plain.
# Browsers reject that MIME type for imported .mjs files, which prevents the
# app module from running and leaves every control without its event handlers.
mimetypes.add_type('text/javascript', '.mjs', strict=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=4173)
    parser.add_argument('--open-browser', action='store_true')
    args = parser.parse_args()
    from tts_core import TangTTS, to_wav_bytes
    from tang_visemes import mouth_cues
    print('載入湯校長語音模型…', flush=True)
    tts = TangTTS()
    lock = threading.Lock()

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(ROOT / 'dist'), **kw)

        def log_message(self, *a):
            pass  # Do not log dialogue text.

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            super().end_headers()

        def guess_type(self, path):
            if Path(path).suffix.lower() == '.mjs':
                return 'text/javascript'
            return super().guess_type(path)

        def do_POST(self):
            if self.path not in ('/api/tang-tts', '/api/transcribe'):
                self.send_error(404)
                return
            # Keep the speech service on this machine and this origin only.
            host = self.headers.get('Host', '')
            allowed = (f'127.0.0.1:{args.port}', f'localhost:{args.port}')
            origin = self.headers.get('Origin')
            if host not in allowed or (origin and origin != f'http://{host}'):
                self.send_error(403)
                return
            if self.path == '/api/transcribe':
                self.transcribe_recording()
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 20000:
                    raise ValueError('Invalid request size')
                req = json.loads(self.rfile.read(length))
                text = req.get('text')
                speed = float(req.get('speed', 0.95))
                if not isinstance(text, str) or not text.strip() or len(text) > 2000:
                    raise ValueError('Text must contain 1–2000 characters')
                if not math.isfinite(speed) or not 0.7 <= speed <= 1.2:
                    raise ValueError('Invalid speed')
            except (ValueError, TypeError, AttributeError):
                self.send_error(400, 'Invalid speech request')
                return
            try:
                wants_json = 'application/json' in self.headers.get('Accept', '')
                timing = [] if wants_json and self.headers.get('X-Tang-Visemes') == '1' else None
                with lock:
                    audio, sr = tts.synth(text, style='A', speed=speed, use_cache=timing is None, timing=timing)
                    body = to_wav_bytes(audio, sr)
                content_type = 'audio/wav'
                if wants_json:
                    payload = {'wav': base64.b64encode(body).decode('ascii')}
                    if timing is not None:
                        payload['cues'] = mouth_cues(audio, sr, timing)
                    body = json.dumps(payload).encode('utf-8')
                    content_type = 'application/json'
                self.send_response(200)
                self.send_header('Content-Type', content_type)
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass  # User stopped playback while synthesis was in progress.
            except Exception:
                self.send_error(500, 'Speech synthesis failed')

        def transcribe_recording(self):
            from local_transcription import transcribe

            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 2_000_000 or self.headers.get_content_type() not in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav'):
                    raise ValueError('Invalid recording')
            except ValueError:
                self.send_error(400, 'Invalid recording')
                return
            try:
                text = transcribe(self.rfile.read(length), self.headers.get('X-Speech-Language'))
            except Exception as error:
                print(f'Local transcription failed: {error}', file=sys.stderr, flush=True)
                self.send_error(503, 'Local speech recognition unavailable')
                return
            body = json.dumps({'text': text}, ensure_ascii=False).encode('utf-8')
            try:
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionError):
                pass

    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print(f'網站與湯校長語音已啟動：http://127.0.0.1:{args.port}/', flush=True)
    if args.open_browser:
        webbrowser.open(f'http://127.0.0.1:{args.port}/')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
