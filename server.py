import os
import sys
import json
import time
import subprocess
import threading
import mimetypes
from datetime import datetime, timezone
from urllib.parse import urlparse, parse_qs
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

IS_WINDOWS = sys.platform == "win32"
IS_MAC = sys.platform == "darwin"

if IS_WINDOWS:
    import ctypes
    from ctypes import wintypes

# Guard stdout/stderr under windowless pythonw.exe (where both are None)
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")

try:
    import cv2
    import numpy as np
    CV2_AVAILABLE = True
except Exception:
    cv2 = None
    np = None
    CV2_AVAILABLE = False

HOST = "127.0.0.1"
PORT = 8787
ROOT = os.path.dirname(os.path.abspath(__file__))
DEBUG_LOG = os.path.join(ROOT, "debug.log")
YUNET_MODEL = os.path.join(ROOT, "vendor", "face_detection_yunet_2023mar.onnx")

CONFLICT_PROCESSES = {
    "streamlabs obs.exe",
    "streamlabs desktop.exe",
    "obs64.exe",
    "xsplit.core.exe",
    "zoom.exe",
    "ms-teams.exe",
    "webex.exe",
}
CONFLICT_PROCESSES_POSIX = {
    "obs",
    "streamlabs desktop",
    "zoom.us",
    "microsoft teams",
    "teams",
    "webex",
    "facetime",
    "photo booth",
}
_extra_pause_apps = os.environ.get("HEADTRACK_PAUSE_APPS", "")
for _app in _extra_pause_apps.split(","):
    _clean = _app.strip().lower()
    if _clean:
        CONFLICT_PROCESSES.add(_clean)
        CONFLICT_PROCESSES_POSIX.add(_clean)

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/html; charset=utf-8", ".html")


# ---------------------------------------------------------------------------
# Fast Cross-Platform Process Enumeration (Win32 ctypes on Windows; ps on macOS/Linux)
# ---------------------------------------------------------------------------
if IS_WINDOWS:
    TH32CS_SNAPPROCESS = 0x00000002
    INVALID_HANDLE_VALUE = ctypes.c_void_p(-1).value

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [
            ("dwSize", wintypes.DWORD),
            ("cntUsage", wintypes.DWORD),
            ("th32ProcessID", wintypes.DWORD),
            ("th32DefaultHeapID", ctypes.c_size_t),
            ("th32ModuleID", wintypes.DWORD),
            ("cntThreads", wintypes.DWORD),
            ("th32ParentProcessID", wintypes.DWORD),
            ("pcPriClassBase", wintypes.LONG),
            ("dwFlags", wintypes.DWORD),
            ("szExeFile", wintypes.WCHAR * 260),
        ]

    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _kernel32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
    _kernel32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    _kernel32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
    _kernel32.Process32FirstW.restype = wintypes.BOOL
    _kernel32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
    _kernel32.Process32NextW.restype = wintypes.BOOL
    _kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    _kernel32.CloseHandle.restype = wintypes.BOOL

    def is_fullscreen_game_running() -> str:
        """Detect ANY fullscreen 3D game or presentation mode (game-agnostic)."""
        try:
            state = ctypes.c_int(0)
            hr = ctypes.windll.shell32.SHQueryUserNotificationState(ctypes.byref(state))
            if hr == 0:
                if state.value == 3:  # QUNS_RUNNING_D3D_FULL_SCREEN
                    return "fullscreen_game"
                if state.value == 4:  # QUNS_PRESENTATION_MODE
                    return "presentation_mode"
        except Exception:
            pass
        return ""

    def get_running_conflict() -> str:
        fs_reason = is_fullscreen_game_running()
        if fs_reason:
            return fs_reason
        snap = _kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
        if not snap or snap == INVALID_HANDLE_VALUE:
            return ""
        try:
            entry = PROCESSENTRY32W()
            entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
            if _kernel32.Process32FirstW(snap, ctypes.byref(entry)):
                while True:
                    exe = entry.szExeFile.lower()
                    if exe in CONFLICT_PROCESSES:
                        return exe
                    if not _kernel32.Process32NextW(snap, ctypes.byref(entry)):
                        break
        except Exception:
            pass
        finally:
            _kernel32.CloseHandle(snap)
        return ""
else:
    def is_fullscreen_game_running() -> str:
        return ""

    def get_running_conflict() -> str:
        try:
            out = subprocess.check_output(
                ["ps", "-A", "-o", "comm="],
                text=True,
                stderr=subprocess.DEVNULL,
                timeout=2,
            )
            for line in out.splitlines():
                base = os.path.basename(line.strip()).lower()
                if base in CONFLICT_PROCESSES_POSIX or base in CONFLICT_PROCESSES:
                    return base
        except Exception:
            pass
        return ""


def append_debug(payload_text: str):
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    line = f"[{ts}] {payload_text.strip()}\n"
    try:
        with open(DEBUG_LOG, "a", encoding="utf-8") as f:
            f.write(line)
    except Exception:
        pass
    print(f"[DEBUG] {line}", end="", flush=True)


class HeadTracker:
    """Auto-releasing local webcam face/eye tracker for Lively Wallpaper."""

    def __init__(self, cam_index: int = 0):
        self.cam_index = cam_index
        self.lock = threading.Lock()
        self.enabled = True
        self.last_poll = 0.0
        self.conflict_app = ""
        self.state = {
            "available": CV2_AVAILABLE and os.path.isfile(YUNET_MODEL),
            "active": False,
            "detected": False,
            "pausedReason": "",
            "x": 0.5,
            "y": 0.5,
            "size": 0.16,
            "ts": 0.0,
            "fps": 0.0,
            "frameMean": 0.0,
        }
        self._stop = threading.Event()
        self._conflict_thread = threading.Thread(target=self._conflict_loop, daemon=True)
        self._conflict_thread.start()
        if self.state["available"]:
            self._thread = threading.Thread(target=self._loop, daemon=True)
            self._thread.start()
        else:
            self.state["pausedReason"] = "opencv_or_model_missing"

    def _conflict_loop(self):
        while not self._stop.is_set():
            found = get_running_conflict()
            with self.lock:
                self.conflict_app = found
            self._stop.wait(2.0)

    def set_enabled(self, flag: bool):
        with self.lock:
            self.enabled = bool(flag)

    def poll(self) -> dict:
        with self.lock:
            self.last_poll = time.monotonic()
            return dict(self.state)

    def stop(self):
        self._stop.set()

    def _release_cap(self, cap):
        if cap is not None:
            try:
                cap.release()
            except Exception:
                pass
        return None

    def _loop(self):
        detector = None
        cap = None
        input_w, input_h = 320, 180
        if IS_WINDOWS:
            backends = [("DSHOW", cv2.CAP_DSHOW), ("MSMF", cv2.CAP_MSMF)]
        elif IS_MAC:
            backends = [("AVFOUNDATION", getattr(cv2, "CAP_AVFOUNDATION", cv2.CAP_ANY)), ("ANY", cv2.CAP_ANY)]
        else:
            backends = [("V4L2", getattr(cv2, "CAP_V4L2", cv2.CAP_ANY)), ("ANY", cv2.CAP_ANY)]
        backend_idx = 0
        smooth_x, smooth_y, smooth_s = None, None, None
        frame_times = []
        last_seen = 0.0
        bad_frames = 0
        stall_since = 0.0
        opened_at = 0.0

        try:
            detector = cv2.FaceDetectorYN.create(
                YUNET_MODEL, "", (input_w, input_h), 0.38, 0.3, 1
            )
            detector.setInputSize((input_w, input_h))
        except Exception as exc:
            with self.lock:
                self.state["available"] = False
                self.state["pausedReason"] = f"detector_init_error: {exc}"
            return

        while not self._stop.is_set():
            now = time.monotonic()

            with self.lock:
                enabled = self.enabled
                last_poll = self.last_poll
                conflict = self.conflict_app

            idle = (now - last_poll) > 12.0
            want_cam = enabled and (not idle) and (not conflict)

            if not want_cam:
                reason = "disabled" if not enabled else (f"paused_for_{conflict}" if conflict else "idle_no_client")
                if cap is not None:
                    cap = self._release_cap(cap)
                    smooth_x = smooth_y = smooth_s = None
                    bad_frames = 0
                    stall_since = 0.0
                    print(f"[HEAD] Released webcam ({reason})", flush=True)
                with self.lock:
                    self.state["active"] = False
                    self.state["detected"] = False
                    self.state["pausedReason"] = reason
                    self.state["fps"] = 0.0
                    self.state["frameMean"] = 0.0
                time.sleep(0.2)
                continue

            if cap is None:
                backend_name, backend = backends[backend_idx % len(backends)]
                try:
                    cap = cv2.VideoCapture(self.cam_index, backend)
                    if not cap.isOpened():
                        cap = self._release_cap(cap)
                        backend_idx += 1
                        with self.lock:
                            self.state["active"] = False
                            self.state["pausedReason"] = f"camera_busy_or_missing_{backend_name}"
                        time.sleep(0.8)
                        continue
                    # Open at Vision Mini TP's native 640x360 so DirectShow never enters timeout mode
                    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 360)
                    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                    opened_at = time.monotonic()
                    bad_frames = 0
                    stall_since = 0.0
                    frame_times = []
                    print(f"[HEAD] Acquired webcam index {self.cam_index} ({backend_name}, 640x360)", flush=True)
                except Exception as exc:
                    cap = self._release_cap(cap)
                    backend_idx += 1
                    with self.lock:
                        self.state["active"] = False
                        self.state["pausedReason"] = f"camera_open_error: {exc}"
                    time.sleep(0.8)
                    continue

            read_start = time.monotonic()
            ret, frame = cap.read()
            read_dt = time.monotonic() - read_start

            mean_raw = float(frame.mean()) if (ret and frame is not None and frame.size > 0) else 0.0
            warming_up = (time.monotonic() - opened_at) < 2.5

            if (not ret or frame is None or frame.size == 0 or (mean_raw < 1.0 and not warming_up)):
                bad_frames += 1
            else:
                bad_frames = 0

            if read_dt > 0.45 and not warming_up:
                if stall_since == 0.0:
                    stall_since = time.monotonic()
            else:
                stall_since = 0.0

            stalled_long = stall_since > 0.0 and (time.monotonic() - stall_since) > 3.0
            if bad_frames >= 12 or stalled_long:
                print(f"[HEAD] Watchdog resetting stalled webcam (bad_frames={bad_frames}, read_dt={read_dt:.2f}s, mean={mean_raw:.2f})", flush=True)
                cap = self._release_cap(cap)
                backend_idx += 1
                bad_frames = 0
                stall_since = 0.0
                time.sleep(0.6)
                continue

            if not ret or frame is None or frame.size == 0:
                time.sleep(0.03)
                continue

            small = cv2.resize(frame, (input_w, input_h))
            mean_b = float(small.mean())
            if mean_b < 45.0:
                small = cv2.convertScaleAbs(small, alpha=1.35, beta=18)

            try:
                _, faces = detector.detect(small)
            except Exception:
                faces = None

            detected = False
            if faces is not None and len(faces) > 0:
                f = faces[0]
                fw = float(f[2])
                rx, ry = float(f[4]), float(f[5])
                lx, ly = float(f[6]), float(f[7])
                nx = ((rx + lx) * 0.5) / input_w
                ny = ((ry + ly) * 0.5) / input_h
                eye_span = float(np.hypot(lx - rx, ly - ry)) / input_w
                ns = max(0.04, eye_span if eye_span > 0.02 else (fw / input_w) * 0.45)

                # Lighter Python smoothing since app.js runs One-Euro Filter + 60fps easing
                alpha = 0.78
                if smooth_x is None:
                    smooth_x, smooth_y, smooth_s = nx, ny, ns
                else:
                    smooth_x += alpha * (nx - smooth_x)
                    smooth_y += alpha * (ny - smooth_y)
                    smooth_s += (alpha * 0.75) * (ns - smooth_s)
                detected = True
                last_seen = now

            t_now = time.monotonic()
            frame_times.append(t_now)
            frame_times = [ft for ft in frame_times if t_now - ft <= 2.0]
            fps = len(frame_times) / max(0.1, (frame_times[-1] - frame_times[0])) if len(frame_times) > 1 else 0.0

            with self.lock:
                self.state["active"] = True
                self.state["pausedReason"] = ""
                self.state["fps"] = round(fps, 1)
                self.state["frameMean"] = round(mean_raw, 2)
                self.state["ts"] = time.time()
                if detected and smooth_x is not None:
                    self.state["detected"] = True
                    self.state["x"] = round(smooth_x, 5)
                    self.state["y"] = round(smooth_y, 5)
                    self.state["size"] = round(smooth_s, 5)
                elif now - last_seen > 1.2:
                    self.state["detected"] = False

            elapsed = time.monotonic() - now
            sleep_for = max(0.004, 0.033 - elapsed)
            time.sleep(sleep_for)

        self._release_cap(cap)


TRACKER = None


class NoCacheHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/head":
            qs = parse_qs(parsed.query)
            if "enable" in qs and TRACKER is not None:
                TRACKER.set_enabled(qs["enable"][0] != "0")
            payload = TRACKER.poll() if TRACKER is not None else {"available": False, "active": False, "detected": False}
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed.path == "/debug":
            qs = parse_qs(parsed.query)
            raw = qs.get("d", [""])[0]
            if raw:
                append_debug(raw)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":true}')
            return

        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/debug":
            length = int(self.headers.get("Content-Length", "0") or "0")
            body = self.rfile.read(min(length, 65536)).decode("utf-8", errors="replace")
            if body:
                try:
                    obj = json.loads(body)
                    append_debug(json.dumps(obj, ensure_ascii=False))
                except Exception:
                    append_debug(body)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":true}')
            return
        self.send_response(404)
        self.end_headers()

    def log_message(self, format, *args):
        msg = format % args
        if "/head" in msg:
            return
        print(f"[{HOST}:{PORT}] {msg}", flush=True)


def main():
    global TRACKER
    TRACKER = HeadTracker(cam_index=0)
    server = ThreadingHTTPServer((HOST, PORT), NoCacheHandler)
    print(f"Serving Head-Tracked 3D Window + Head Bridge at http://{HOST}:{PORT}/ (localhost-only, cv2={CV2_AVAILABLE})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if TRACKER is not None:
            TRACKER.stop()
        server.server_close()


if __name__ == "__main__":
    main()
