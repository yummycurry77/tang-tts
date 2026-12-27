"""用法：
  python speak.py "大家好，我是湯校長。"             # 直接播放
  python speak.py "歡迎來到長庚大學。" --speed 0.95 --out a.wav
  python speak.py                                     # 互動模式：打一句、按 Enter 就播
"""
import argparse, os, shutil, subprocess, sys, tempfile, time
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from tts_core import TangTTS, to_wav_bytes, STYLE_INFO

ap = argparse.ArgumentParser()
ap.add_argument('text', nargs='?'); ap.add_argument('--style', default='A', help='A（2025 開箱日影片的聲音，目前只有這一種）')
ap.add_argument('--speed', type=float, default=0.95, help='語速，1.0 原速，0.9 比較慢')
ap.add_argument('--out', help='存成 wav 檔（不播放）')
a = ap.parse_args()
t0 = time.time(); tts = TangTTS(); print(f'模型載入 {time.time() - t0:.1f} 秒；語氣 {a.style}（{STYLE_INFO.get(a.style, "")}）', file=sys.stderr)

def say(text):
    t = time.time(); y, sr = tts.synth(text, style=a.style, speed=a.speed); dt = time.time() - t
    print(f'  生成 {dt:.2f} 秒，音檔 {len(y) / sr:.1f} 秒', file=sys.stderr)
    if a.out:
        with open(a.out, 'wb') as fo: fo.write(to_wav_bytes(y, sr))
        return
    f = tempfile.NamedTemporaryFile(suffix='.wav', delete=False); f.write(to_wav_bytes(y, sr)); f.close()
    if play(f.name): os.unlink(f.name)
    else: print(f'  找不到播放程式，音檔存在：{f.name}', file=sys.stderr)


def play(path):
    """Mac: afplay；Windows: winsound（內建）；Ubuntu: paplay / aplay / ffplay（有哪個用哪個）。"""
    if sys.platform == 'darwin':
        subprocess.run(['afplay', path]); return True
    if os.name == 'nt':
        import winsound; winsound.PlaySound(path, winsound.SND_FILENAME); return True
    for cmd in (['paplay', path], ['aplay', '-q', path], ['ffplay', '-nodisp', '-autoexit', '-loglevel', 'quiet', path]):
        if shutil.which(cmd[0]):
            subprocess.run(cmd); return True
    return False

if a.text: say(a.text)
else:
    print('打字後按 Enter 播放，Ctrl+C 離開。', file=sys.stderr)
    try:
        while True:
            s = input('> ').strip()
            if s: say(s)
    except (KeyboardInterrupt, EOFError): pass
