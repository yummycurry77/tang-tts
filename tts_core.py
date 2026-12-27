"""湯校長語音（離線、即時）：中文文字 -> 長庚大學湯明哲校長的聲音。

全部在 CPU 上跑（onnxruntime）。伺服器 CPU 上一句 3–5 秒的話約 0.7–1 秒生成完（Mac 尚未實測）。
"""
import os, sys, re, json, time
import numpy as np
import onnxruntime as ort

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error')   # 不顯示「找不到 PyTorch」之類無關的提示（本程式不需要 PyTorch）
try:                                   # jieba_fast 裝不起來時，改用純 Python 的 jieba
    import jieba_fast  # noqa: F401
except ImportError:
    import jieba, jieba.posseg
    sys.modules['jieba_fast'] = jieba; sys.modules['jieba_fast.posseg'] = jieba.posseg
os.environ.setdefault('bert_path', os.path.join(HERE, 'text', 'g2pw_tokenizer'))
import logging; logging.getLogger('jieba').setLevel(logging.WARNING); logging.getLogger('jieba_fast').setLevel(logging.WARNING)
from text.chinese2 import g2p, text_normalize  # noqa: E402

PUNCT = {',', '.', '?', '!', '…', '-'}

# 台灣讀音（拼音前處理用的是大陸字典）。模型是用「聲母＋韻母」組合發音，所以在這裡改讀音即可，不必重新訓練。
# 鍵是簡體字（前處理會先轉成簡體）。
TW_CHAR = {'期': ('q', 'i2'), '究': ('j', 'iu4'), '垃': ('l', 'e4'), '圾': ('s', 'e4'), '暂': ('zh', 'an4'),
           '质': ('zh', 'ir2'), '液': ('y', 'i4'), '危': ('w', 'ei2'), '微': ('w', 'ei2'), '企': ('q', 'i4')}
TW_WORD = {'头发': (1, ('f', 'a3')), '理发': (1, ('f', 'a3')), '白发': (1, ('f', 'a3')), '毛发': (1, ('f', 'a3'))}
STYLE_INFO = {'A': '2025 開箱日', 'B': '親切訪談（舊版）'}
AI_RE = re.compile(r'(?<![A-Za-z])[Aa] ?[Ii](?![A-Za-z])')   # 「AI」照校長的唸法（ㄟ ㄞ）


class TangTTS:
    def __init__(self, model_dir=os.path.join(HERE, 'model'), threads=4, tw_reading=True):
        self.tw = tw_reading
        self.meta = json.load(open(os.path.join(model_dir, 'tokens.json'), encoding='utf-8'))
        so = ort.SessionOptions(); so.intra_op_num_threads = threads
        load = lambda f: ort.InferenceSession(os.path.join(model_dir, f), so, providers=['CPUExecutionProvider'])
        # 新版模型分成兩段（enc 預測每個音多長、dec 發聲），中間可以調整每個字的長短，讓語速平穩、句尾唸完整
        self.split = os.path.exists(os.path.join(model_dir, 'enc.onnx'))
        if self.split: self.enc, self.dec = load('enc.onnx'), load('dec.onnx')
        else: self.sess = load('model.onnx')
        self.sr = self.meta['sample_rate']
        # 預錄句子（伺服器上大模型挑最清楚的版本），文字完全相同時直接播放
        self.cache_dir = os.path.join(HERE, 'cache'); self.cache = {}
        ip = os.path.join(self.cache_dir, 'index.json')
        if os.path.exists(ip):
            for k, v in json.load(open(ip, encoding='utf-8')).items(): self.cache[self._key(k)] = v
        self.last_cached = 0
        self.eq = self._load_eq(os.path.join(model_dir, 'eq.json'))
        self.synth('你好。', style=next(iter(self.meta['styles'])))   # warm-up so the first real sentence is fast

    # 音色補償：讓合成聲音的高頻（ㄙ、ㄕ、ㄒ、ㄘ 等子音）跟校長原音一樣清楚。eq.json 是各頻段要補幾 dB。
    def _load_eq(self, path, n=512):
        if not os.path.exists(path): return None
        e = json.load(open(path, encoding='utf-8'))
        f = np.fft.rfftfreq(n, 1.0 / self.sr)
        g = np.interp(np.log(np.maximum(f, 1.0)), np.log(e['freq']), e['gain_db'])
        h = np.fft.irfft(10 ** (g / 20), n)
        return (np.roll(h, n // 2) * np.hanning(n)).astype(np.float64)   # linear phase, delay n/2

    def _apply_eq(self, y):
        if self.eq is None or len(y) == 0: return y
        n = len(self.eq); N = 1 << int(np.ceil(np.log2(len(y) + n)))
        z = np.fft.irfft(np.fft.rfft(y, N) * np.fft.rfft(self.eq, N), N)
        return z[n // 2:n // 2 + len(y)].astype(np.float32)

    @staticmethod
    def _key(t):
        return re.sub(r'[^\w]', '', t)

    def _cached(self, text, style):
        f = self.cache.get(self._key(text), {}).get(style)
        if not f: return None
        import wave
        with wave.open(os.path.join(self.cache_dir, f), 'rb') as w:
            if w.getframerate() != self.sr: return None
            return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768

    def phones(self, text):
        norm = text_normalize(AI_RE.sub('誒愛', text))
        ph, w2p = g2p(norm)
        if self.tw and len(w2p) == len(norm) and sum(w2p) == len(ph):
            pos, start = [], 0
            for n in w2p: pos.append(start); start += n
            fix = {}
            for i, c in enumerate(norm):
                if c in TW_CHAR and w2p[i] == 2: fix[i] = TW_CHAR[c]
            for w, (k, pr) in TW_WORD.items():
                j = norm.find(w)
                while j >= 0:
                    if w2p[j + k] == 2: fix[j + k] = pr
                    j = norm.find(w, j + 1)
            ph = list(ph)
            for i, (a, b) in fix.items():
                if a in self.meta['token_to_id'] and b in self.meta['token_to_id']: ph[pos[i]], ph[pos[i] + 1] = a, b
        out = []
        for p in ph:
            if p in PUNCT and out and out[-1] in PUNCT: continue
            if p in self.meta['token_to_id']: out.append(p)
        return out

    def _one(self, text, sid, speed, noise, noise_dp, steady=True, timing=None):
        ph = self.phones(text)
        if not ph: return np.zeros(0, dtype=np.float32)
        ids = [self.meta['token_to_id'][p] for p in ph]
        if self.meta['add_blank']:
            b = self.meta['blank_id']; ids = [b] + [x for i in ids for x in (i, b)]
        x = np.array([ids], dtype=np.int64)
        if not self.split:
            y = self.sess.run(None, {'input': x, 'input_lengths': np.array([x.shape[1]], dtype=np.int64),
                                     'scales': np.array([noise, 1.0 / speed, noise_dp], dtype=np.float32),
                                     'sid': np.array([sid], dtype=np.int64)})[0]
            return self._apply_eq(y.reshape(-1).astype(np.float32))
        sid = np.array([sid], dtype=np.int64)
        m_p, logs_p, w = self.enc.run(None, {'input': x, 'input_lengths': np.array([x.shape[1]], dtype=np.int64),
                                             'sid': sid, 'noise_dp': np.array([noise_dp], dtype=np.float32)})
        w = w.reshape(-1) / speed
        dur = self._pace(ph, w) if steady else np.ceil(w)
        self.last_dur = dur
        y = self.dec.run(None, {'m_p': m_p, 'logs_p': logs_p, 'dur': dur[None].astype(np.float32),
                                'sid': sid, 'noise': np.array([noise], dtype=np.float32)})[0]
        y = self._apply_eq(y.reshape(-1).astype(np.float32))
        if timing is not None and np.sum(dur) > 0:
            edges = np.rint(np.r_[0, np.cumsum(dur)] * len(y) / np.sum(dur)).astype(int)
            for i, phone in enumerate(ph):
                start = 2 * i + 1 if self.meta['add_blank'] else i
                end = start + (2 if self.meta['add_blank'] else 1)
                timing.append((int(edges[start]), int(edges[end]), phone))
        return y

    # 節奏：校長本人講話有明顯的輕重快慢（2025 開箱日影片量到的起伏比平均唸法大一倍以上），
    # 所以這裡不把每個字拉平（STEADY = 0，保留模型學到的校長本人節奏）；
    # 但太短的字補到最短長度（SYL_FLOOR），避免唸得太快而含糊。
    # 逗號前、句尾的最後一個字稍微拉長，把話說完整、不倉促收尾。
    STEADY, END_LONG, COMMA_LONG, END_MIN, COMMA_MIN, PAUSE_MIN = 0.0, 1.25, 1.15, 10, 8, 20
    FIRST_CAP = 10.0
    SYL_FLOOR = 0.7        # 每個字至少是這個短句中間值的幾倍長（0 = 不限制）

    def _pace(self, ph, w):
        d = w.astype(np.float64).copy()
        tok = lambda i: 2 * i + 1 if self.meta['add_blank'] else i           # phone i -> token index
        nxt = lambda j: [j + 1] if self.meta['add_blank'] and j + 1 < len(d) else []
        phrases, cur = [], []
        i = 0
        while i < len(ph):
            p = ph[i]
            if p in PUNCT:
                if cur: phrases.append((cur, p)); cur = []
                for j in [tok(i)] + nxt(tok(i)): d[j] = max(d[j], self.PAUSE_MIN / 2)
                i += 1; continue
            if not p[-1].isdigit() and i + 1 < len(ph) and ph[i + 1][-1].isdigit():   # 聲母 + 韻母
                ini, fin = tok(i), tok(i + 1); i += 2
            else:
                ini, fin = None, tok(i); i += 1
            body = ([ini] + nxt(ini) if ini is not None else []) + [fin] + nxt(fin)
            cur.append((ini, fin, body))
        if cur: phrases.append((cur, '.'))
        first = True
        for syl, end in phrases:
            if first and syl[0][0] is not None and self.FIRST_CAP:              # 句首不要拖一段空白
                d[syl[0][0]] = min(d[syl[0][0]], self.FIRST_CAP)
            first = False
            core = syl[:-1] if len(syl) > 1 else []
            if len(core) >= 2:
                D = np.array([d[b].sum() for *_, b in core])
                tot = D.sum(); med = np.median(D)
                f = (med / np.maximum(D, 1e-3)) ** self.STEADY
                for (ini, fin, b), k in zip(core, f):
                    for j in b: d[j] *= (np.sqrt(k) if j == ini else k)
                D2 = np.array([d[b].sum() for *_, b in core]); r = tot / D2.sum()
                for *_, b in core: d[b] *= r
                if self.SYL_FLOOR:                                              # 太短的字會唸糊（例如「校」變「秀」），補到最短長度
                    for ini, fin, b in core:
                        need = self.SYL_FLOOR * med - d[b].sum()
                        if need > 0:
                            vb = [fin] + nxt(fin); d[vb] += need * d[vb] / max(d[vb].sum(), 1e-3)
            ini, fin, b = syl[-1]
            sent_end = end in '.?!…'
            L, mn = (self.END_LONG, self.END_MIN) if sent_end else (self.COMMA_LONG, self.COMMA_MIN)
            d[fin] = max(d[fin] * L, mn)
            for j in nxt(fin): d[j] = max(d[j] * L, 4.0)
        return np.ceil(d)

    def synth(self, text, style='A', speed=0.95, noise=None, noise_dp=None, pause=0.35, use_cache=True, steady=True, timing=None):
        """回傳 (audio float32, sample_rate)。長文字會依句號、問號切開，句間停頓 pause 秒。
        use_cache=True 時，跟預錄句子完全相同的句子直接用預錄版（語速固定）。"""
        ns, _, nd = self.meta['scales']
        noise = ns if noise is None else noise; noise_dp = nd if noise_dp is None else noise_dp
        sid = self.meta['styles'].get(style, 0)
        parts = [s for s in re.split(r'(?<=[。！？!?\n])', text) if s.strip()]
        gap = np.zeros(int(pause * self.sr), dtype=np.float32); out = []; self.last_cached = 0
        offset = 0
        for s in parts:
            y = self._cached(s.strip(), style) if use_cache else None
            if y is not None:
                self.last_cached += 1
                if timing is not None:
                    timing.append((offset, offset + len(y), None))
            else:
                segment = [] if timing is not None else None
                y = self._one(s.strip(), sid, speed, noise, noise_dp, steady, segment)
                if segment:
                    timing.extend((offset + start, offset + end, phone) for start, end, phone in segment)
            out += [y, gap]
            offset += len(y) + len(gap)
        y = np.concatenate(out) if out else np.zeros(1, dtype=np.float32)
        return np.clip(y / (np.abs(y).max() + 1e-6) * 0.9, -1, 1), self.sr


def to_wav_bytes(y, sr):
    import io, wave
    pcm = (y * 32767).astype(np.int16).tobytes(); buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm)
    return buf.getvalue()

