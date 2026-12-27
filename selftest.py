"""自我檢查：載入模型、生成兩句話、檢查聲音正常，最後印出 SELFTEST OK。
  python selftest.py      （或 python launcher.py --selftest）
成功時結束碼 0，並在這個資料夾存一個 selftest.wav 可以試聽。
"""
import os, platform, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)


def check(ok, msg):
    print(('  [OK]   ' if ok else '  [FAIL] ') + msg, flush=True)
    if not ok:
        print('SELFTEST FAILED', flush=True); sys.exit(1)


print(f'系統 {platform.system()} {platform.release()} / {platform.machine()}，Python {platform.python_version()}', flush=True)
for f in ('model/enc.onnx', 'model/dec.onnx', 'model/tokens.json', 'text/G2PWModel/g2pW.onnx', 'cache/index.json'):
    check(os.path.exists(os.path.join(HERE, f)), f'檔案存在：{f}')
try:
    import numpy as np, onnxruntime as ort
    from tts_core import TangTTS, to_wav_bytes
except Exception as e:
    check(False, f'載入套件失敗：{type(e).__name__}: {e}')
check(True, f'套件載入（onnxruntime {ort.__version__}）')

t0 = time.time(); tts = TangTTS(); check(True, f'模型載入 {time.time() - t0:.1f} 秒')
ph = tts.phones('研究的品質')
check('iu4' in ph and 'ir2' in ph, f'台灣讀音（研究 jiu4、品質 zhir2）：{" ".join(ph)}')

out = []
for text, want_cache in (('大家好，我是長庚大學校長湯明哲，很高興見到大家。', True), ('今天天氣不錯，歡迎大家來到校園走走。', False)):
    t0 = time.time(); y, sr = tts.synth(text, style='A', speed=0.95); dt = time.time() - t0
    sec = len(y) / sr; rms = float(np.sqrt(np.mean(y ** 2)))
    check(1.0 < sec < 15 and rms > 0.01 and np.isfinite(y).all(), f'生成「{text}」：{sec:.1f} 秒音檔，花 {dt:.2f} 秒')
    if want_cache: check(tts.last_cached == 1, '固定句子使用預錄版')
    out += [y, np.zeros(int(0.5 * sr), np.float32)]
with open(os.path.join(HERE, 'selftest.wav'), 'wb') as f: f.write(to_wav_bytes(np.concatenate(out), sr))
check(True, '已存 selftest.wav（可以點開試聽）')
print('SELFTEST OK', flush=True)
