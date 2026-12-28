"""What is asked from Windows. Plain ctypes, nothing to install."""
import ctypes as C
import subprocess
import sys
from pathlib import Path

ON = sys.platform == "win32"
_events = {}
if ON:
    from ctypes import wintypes as W
    k32 = C.WinDLL("kernel32", use_last_error=True)
    for fn in ("CreateEventW", "OpenEventW"):
        getattr(k32, fn).restype = W.HANDLE
    k32.CreateEventW.argtypes = [C.c_void_p, W.BOOL, W.BOOL, W.LPCWSTR]
    k32.OpenEventW.argtypes = [W.DWORD, W.BOOL, W.LPCWSTR]
    k32.SetEvent.argtypes = k32.CloseHandle.argtypes = [W.HANDLE]
    k32.WaitForSingleObject.argtypes = [W.HANDLE, W.DWORD]


# ---------- one copy of each program ----------
def first_copy(name) -> bool:
    if not ON:
        return True
    e = _events[name] = k32.CreateEventW(None, False, False, "The5Seas." + name)
    if C.get_last_error() == 183:                               # it exists already: tell the running copy to show itself
        k32.SetEvent(e)
        return False
    return True


def called(name) -> bool:
    e = _events.get(name)
    return bool(e) and k32.WaitForSingleObject(e, 0) == 0


def running(name) -> bool:
    if not ON:
        return True
    e = k32.OpenEventW(0x00100000, False, "The5Seas." + name)
    if e:
        k32.CloseHandle(e)
    return bool(e)


def start(*words):
    """Start another of my programs without a black window."""
    pyw = Path(sys.executable).with_name("pythonw.exe")
    subprocess.Popen([str(pyw if ON and pyw.exists() else sys.executable), *map(str, words)], cwd=str(Path(words[0]).parent), close_fds=True, **({"creationflags": 0x8 | 0x200} if ON else {}))
