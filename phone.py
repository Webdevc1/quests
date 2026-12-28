"""How the phone gets here: this laptop's address, and a QR code to scan. The QR code is drawn from scratch, so nothing has to be installed."""
import json
import os
import shutil
import subprocess
from pathlib import Path

PORT = int(os.environ.get("QUESTS_PORT", 8787))


def tailscale():
    for p in (shutil.which("tailscale"), r"C:\Program Files\Tailscale\tailscale.exe"):
        if p and Path(p).exists():
            return p


def _ask(*words):
    try:
        r = subprocess.run([tailscale(), *words], capture_output=True, text=True, timeout=8, stdin=subprocess.DEVNULL, **({"creationflags": 0x08000000} if os.name == "nt" else {}))
        return json.loads(r.stdout) if r.returncode == 0 else {}
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return {}


def address():
    """state: none (Tailscale isn't installed), out (not signed in), off (not sharing yet), on."""
    here = {"url": f"http://127.0.0.1:{PORT}"}
    if not tailscale():
        return {**here, "state": "none"}
    s = _ask("status", "--json")
    name = (s.get("Self") or {}).get("DNSName", "").rstrip(".")
    if s.get("BackendState") != "Running" or not name:
        return {**here, "state": "out"}
    web = _ask("serve", "status", "--json").get("Web") or {}
    for host, site in web.items():
        if any(str(h.get("Proxy", "")).endswith(f":{PORT}") for h in (site.get("Handlers") or {}).values()):
            at, port = host.rsplit(":", 1)
            return {"url": f"https://{at}" + ("" if port == "443" else f":{port}"), "state": "on"}
    return {**here, "state": "off"}


# ---------- a QR code ----------
# Versions 1 to 6 with the lowest error correction: up to 134 letters. (data bytes, check bytes per block, blocks, corner of the small square)
SIZES = [(19, 7, 1, 0), (34, 10, 1, 18), (55, 15, 1, 22), (80, 20, 1, 26), (108, 26, 1, 30), (136, 18, 2, 34)]
EXP, LOG = [0] * 512, [0] * 256
_x = 1
for _i in range(255):
    EXP[_i], LOG[_x] = _x, _i
    _x = (_x << 1) ^ (0x11D if _x & 128 else 0)
for _i in range(255, 512):
    EXP[_i] = EXP[_i - 255]


def _times(a, b):
    return EXP[LOG[a] + LOG[b]] if a and b else 0


def _checks(data, n):
    """Reed-Solomon: the remainder that lets a camera repair a few unreadable squares."""
    g = [1]
    for i in range(n):
        g = [a ^ b for a, b in zip(g + [0], [0] + [_times(c, EXP[i]) for c in g])]
    rest = list(data) + [0] * n
    for i in range(len(data)):
        f = rest[i]
        for j in range(n + 1):
            rest[i + j] ^= _times(g[j], f)
    return rest[-n:]


MASKS = [lambda r, c: (r + c) % 2, lambda r, c: r % 2, lambda r, c: c % 3, lambda r, c: (r + c) % 3, lambda r, c: (r // 2 + c // 3) % 2,
         lambda r, c: r * c % 2 + r * c % 3, lambda r, c: (r * c % 2 + r * c % 3) % 2, lambda r, c: ((r + c) % 2 + r * c % 3) % 2]


def _ugly(m):
    """Long runs and big blocks of one colour are hard to read, so the mask with the fewest of them wins."""
    n, bad = len(m), 0
    for lines in (m, list(zip(*m))):
        for line in lines:
            run = 1
            for a, b in zip(line, list(line[1:]) + [None]):
                if a == b:
                    run += 1
                else:
                    bad += run - 2 if run >= 5 else 0
                    run = 1
            s = "".join(map(str, line))
            bad += 40 * (s.count("10111010000") + s.count("00001011101"))
    bad += 3 * sum(m[r][c] == m[r + 1][c] == m[r][c + 1] == m[r + 1][c + 1] for r in range(n - 1) for c in range(n - 1))
    return bad + 10 * int(abs(sum(map(sum, m)) * 100 / n / n - 50) // 5)


def qr(text):
    """Rows of 0 and 1."""
    raw = text.encode()
    v = next((i for i, s in enumerate(SIZES) if len(raw) + 2 <= s[0]), None)
    if v is None:
        raise ValueError("too long for this QR code")
    room, checks, blocks, small = SIZES[v]
    bits = "0100" + f"{len(raw):08b}" + "".join(f"{b:08b}" for b in raw) + "0000"
    bits += "0" * (-len(bits) % 8)
    data = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]
    data += [(236, 17)[i % 2] for i in range(room - len(data))]
    size = room // blocks
    parts = [data[i * size:(i + 1) * size] for i in range(blocks)]
    ends = [_checks(p, checks) for p in parts]
    stream = "".join(f"{b:08b}" for group in (parts, ends) for col in zip(*group) for b in col) + "0" * 7

    n = 21 + 4 * v
    m = [[None] * n for _ in range(n)]

    def square(r0, c0):
        for r in range(-1, 8):
            for c in range(-1, 8):
                if 0 <= r0 + r < n and 0 <= c0 + c < n:
                    m[r0 + r][c0 + c] = int(max(abs(r - 3), abs(c - 3)) in (0, 1, 3))
    square(0, 0), square(0, n - 7), square(n - 7, 0)
    if small:
        for r in range(-2, 3):
            for c in range(-2, 3):
                m[small + r][small + c] = int(max(abs(r), abs(c)) != 1)
    for i in range(8, n - 8):
        m[6][i] = m[i][6] = 1 - i % 2
    spots = [[(8, i) for i in (0, 1, 2, 3, 4, 5, 7, 8)] + [(i, 8) for i in (7, 5, 4, 3, 2, 1, 0)], [(n - 1 - i, 8) for i in range(7)] + [(8, n - 8 + i) for i in range(8)]]
    for r, c in spots[0] + spots[1]:
        m[r][c] = 0
    m[n - 8][8] = 1
    free, up = [], True
    for right in (*range(n - 1, 6, -2), 5, 3, 1):
        for r in range(n - 1, -1, -1) if up else range(n):
            free += [(r, c) for c in (right, right - 1) if m[r][c] is None]
        up = not up
    best = None
    for k, mask in enumerate(MASKS):
        t = [row[:] for row in m]
        for (r, c), b in zip(free, stream):
            t[r][c] = int(b) ^ (mask(r, c) == 0)
        code = (0b01 << 3 | k) << 10
        rest = code
        for i in range(14, 9, -1):
            if rest >> i & 1:
                rest ^= 0b10100110111 << (i - 10)
        code = (code | rest) ^ 0b101010000010010
        for where in spots:
            for i, (r, c) in enumerate(where):
                t[r][c] = code >> (14 - i) & 1
        t[n - 8][8] = 1
        score = _ugly(t)
        if best is None or score < best[0]:
            best = score, t
    return best[1]
