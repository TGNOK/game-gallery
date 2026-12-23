"""Windows 上的画廊窗口：启动本机后台，用 Edge 的应用窗口显示，关掉窗口后台也结束。"""
import ctypes, json, os, shutil, subprocess, sys, time, urllib.request, webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get('GALLERY_PORT') or 8765)
URL = f'http://127.0.0.1:{PORT}'
HOME = Path(os.environ.get('LOCALAPPDATA') or Path.home()) / 'GameGallery'
LOG = HOME / 'server.log'
NO_WINDOW = 0x08000000
ZH = ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3FF == 4
NET = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def t(zh, en):
    return zh if ZH else en


def box(text, icon=0x10):
    ctypes.windll.user32.MessageBoxW(None, text, 'Game Gallery', icon | 0x10000)


def running():
    """正在运行的画廊返回它的信息；没有运行返回 None；端口被别的程序占用返回 False。"""
    try:
        info = json.load(NET.open(URL + '/api/version', timeout=3))
        return info if 'version' in info else False
    except urllib.error.HTTPError:
        return False
    except (OSError, ValueError, AttributeError) as e:
        refused = isinstance(getattr(e, 'reason', e), (ConnectionRefusedError, TimeoutError))
        return None if refused else False


def browser():
    import winreg
    for exe in ('msedge.exe', 'chrome.exe'):
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                path = winreg.QueryValue(hive, r'SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths' + '\\' + exe).strip('"')
                if Path(path).is_file():
                    return path
            except OSError:
                pass
        if shutil.which(exe):
            return shutil.which(exe)
    for base in ('ProgramFiles(x86)', 'ProgramFiles'):
        path = Path(os.environ.get(base, '')) / r'Microsoft\Edge\Application\msedge.exe'
        if path.is_file():
            return str(path)
    return None


def start_server():
    want = str(int((ROOT / 'server.py').stat().st_mtime))
    info = running()
    if info and str(info['version']) == want:
        return None
    if info and info.get('pid'):
        os.kill(int(info['pid']), 9)      # 只结束画廊自己的旧后台
        time.sleep(1)
        info = running()
    if info is not None:
        raise RuntimeError(t(f'{PORT} 端口被其他程序占用，画廊无法启动。', f'Port {PORT} is used by another program.'))
    log = open(LOG, 'wb')
    server = subprocess.Popen([sys.executable, str(ROOT / 'server.py'), '--app'], cwd=ROOT, stdin=subprocess.PIPE,
                              stdout=log, stderr=log, creationflags=NO_WINDOW)
    for _ in range(80):
        if running():
            return server
        if server.poll() is not None:
            break
        time.sleep(.25)
    server.kill()
    raise RuntimeError(t('画廊没有打开。', 'The gallery did not open.') + '\n\n' + LOG.read_text('utf-8', 'replace')[-600:])


def main():
    HOME.mkdir(parents=True, exist_ok=True)
    server = None
    try:
        server = start_server()
        exe = browser()
        if exe:
            # 单独的浏览器资料夹，不影响平时用的 Edge；关掉画廊窗口后这个进程才结束
            subprocess.run([exe, f'--app={URL}/', f'--user-data-dir={HOME / "Browser"}', '--window-size=1320,900',
                            '--no-first-run', '--no-default-browser-check', '--disable-background-mode'])
        else:
            webbrowser.open(URL)
            if server:
                box(t('画廊正在浏览器中运行。用完后点「确定」关闭。', 'The gallery is running in your browser. Press OK to stop it.'), 0x40)
    except Exception as e:
        box(str(e))
    finally:
        if server and server.poll() is None:
            server.stdin.close()          # 后台写完手上的数据再退出
            try:
                server.wait(10)
            except subprocess.TimeoutExpired:
                server.kill()


if __name__ == '__main__':
    main()
