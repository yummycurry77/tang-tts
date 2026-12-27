"""一鍵啟動（Mac / Windows / Ubuntu 通用）。

第一次執行會在這個資料夾裡建立 .venv 並安裝套件（需要網路，約 3–5 分鐘），之後就直接啟動。
  python launcher.py              網頁介面（預設，會自動開瀏覽器）
  python launcher.py --cli        終端機打字模式
  python launcher.py --selftest   自我檢查（安裝完先跑這個）
  python launcher.py --socrates  完整語音對話（語音轉寫／可打斷／湯校長聲音）
  python launcher.py --port 8801  換埠號
  python launcher.py --no-browser 不自動開瀏覽器
"""
import argparse, hashlib, os, platform, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
VENV = os.path.join(HERE, '.venv')
VPY = os.path.join(VENV, 'Scripts', 'python.exe') if os.name == 'nt' else os.path.join(VENV, 'bin', 'python')
REQ = os.path.join(HERE, 'requirements.txt')
MARK = os.path.join(VENV, '.installed')
SOCRATES_ROOT = os.path.join(HERE, 'socratesvoice3')


def die(msg):
    print('\n[錯誤] ' + msg, flush=True); sys.exit(1)


def run(cmd):
    print('  $ ' + ' '.join(cmd), flush=True)
    return subprocess.call(cmd)


def venv_works():
    """Return whether the existing virtual environment runs on this host.

    A copied project can contain a virtual environment from macOS or Linux.
    On Windows that directory may exist without ``Scripts/python.exe``; even
    when a launcher exists, probing it avoids reusing a foreign interpreter.
    """
    if not os.path.isfile(VPY):
        return False
    try:
        return subprocess.run(
            [VPY, '-c', 'import sys; print(sys.executable)'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            timeout=10, check=False,
        ).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def ensure_env():
    v = sys.version_info
    if v < (3, 9):
        die(f'需要 Python 3.9 以上（建議 3.12），目前是 {v.major}.{v.minor}。')
    if sys.platform == 'win32' and (v.major, v.minor) != (3, 12):
        die(f'Windows 版固定使用 Python 3.12，目前是 {v.major}.{v.minor}。請執行：py -3.12 launcher.py')
    if sys.maxsize <= 2 ** 32:
        die('需要 64 位元的 Python。')
    if os.path.exists(VENV) and not venv_works():
        print('現有 .venv 不是這個作業系統可用的環境，重新建立…', flush=True)
        try:
            shutil.rmtree(VENV)
        except OSError as e:
            die(f'無法移除舊的 .venv：{e}')
    if not os.path.isfile(VPY):
        print(f'第一次使用：建立環境（Python {v.major}.{v.minor}）…', flush=True)
        if run([sys.executable, '-m', 'venv', VENV]) != 0 or not os.path.exists(VPY):
            hint = (f'Ubuntu 請先執行：sudo apt install python{v.major}.{v.minor}-venv' if sys.platform.startswith('linux')
                    else '請確認 Python 是從 python.org 安裝的完整版本。')
            shutil.rmtree(VENV, ignore_errors=True)
            die('建立環境失敗。' + hint)
    want = '\n'.join((
        hashlib.md5(open(REQ, 'rb').read()).hexdigest(),
        f'{v.major}.{v.minor}',
        sys.platform,
        platform.machine(),
    ))
    try:
        have = open(MARK, encoding='ascii').read().strip()
    except (OSError, UnicodeError):
        have = ''
    if have != want:
        print('安裝套件中（只有第一次需要，約 3–5 分鐘）…', flush=True)
        run([VPY, '-m', 'pip', 'install', '--upgrade', 'pip'])
        if run([VPY, '-m', 'pip', 'install', '-r', REQ]) != 0:
            die('套件安裝失敗。請確認網路正常；Python 建議 3.10–3.12（太新的版本可能還沒有 onnxruntime）。')
        with open(MARK, 'w', encoding='ascii') as f: f.write(want)


def main():
    ap = argparse.ArgumentParser(description='湯校長語音')
    ap.add_argument('--cli', action='store_true'); ap.add_argument('--selftest', action='store_true')
    ap.add_argument('--socrates', '--voice-app', dest='socrates', action='store_true',
                    help='啟動 SocratesVoice 語音對話（語音轉寫、可打斷、湯校長語音）')
    ap.add_argument('--port', type=int, default=8766); ap.add_argument('--no-browser', action='store_true')
    a = ap.parse_args()
    ensure_env()
    env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8')
    base = [VPY, '-s', '-X', 'utf8']
    if a.selftest: cmd = base + [os.path.join(HERE, 'selftest.py')]
    elif a.socrates:
        dist = os.path.join(SOCRATES_ROOT, 'dist', 'index.html')
        if not os.path.isfile(dist):
            die('找不到 socratesvoice3\\dist\\index.html，請先在 socratesvoice3 資料夾執行 npm run build。')
        cmd = base + [os.path.join(SOCRATES_ROOT, 'local_server.py'), '--port', str(a.port)]
        if not a.no_browser: cmd.append('--open-browser')
    elif a.cli: cmd = base + [os.path.join(HERE, 'speak.py')]
    else: cmd = base + [os.path.join(HERE, 'app.py'), str(a.port)] + (['--no-browser'] if a.no_browser else [])
    try:
        sys.exit(subprocess.call(cmd, env=env, cwd=HERE))
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
