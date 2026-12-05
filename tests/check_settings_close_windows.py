"""Run on an interactive Windows desktop with Python/Tk and the project's Rust toolchain.

Builds a separate debug application with a random Tauri identifier. The native receiver
measures a real WM_LBUTTONDOWN after requesting the system Close command. No installed
application or its store is used. Run with python tests/check_settings_close_windows.py.
"""
import ctypes as C
import json
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
import uuid
from ctypes import wintypes as W

if sys.platform != "win32":
    raise SystemExit("Requires a native Windows desktop")
import tkinter as tk

ROOT = Path(__file__).resolve().parents[1]
u = C.WinDLL("user32", use_last_error=True)


def native(name, result, *arguments):
    fn = getattr(u, name)
    fn.restype, fn.argtypes = result, arguments
    return fn


ENUM = C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
enum = native("EnumWindows", W.BOOL, ENUM, W.LPARAM)
owner = native("GetWindowThreadProcessId", W.DWORD, W.HWND, C.POINTER(W.DWORD))
visible = native("IsWindowVisible", W.BOOL, W.HWND)
style = native("GetWindowLongW", W.LONG, W.HWND, C.c_int)
rect = native("GetWindowRect", W.BOOL, W.HWND, C.POINTER(W.RECT))
top = native("GetAncestor", W.HWND, W.HWND, W.UINT)
hit = native("WindowFromPoint", W.HWND, W.POINT)
place = native("SetWindowPos", W.BOOL, W.HWND, W.HWND, C.c_int, C.c_int, C.c_int, C.c_int, W.UINT)
post = native("PostMessageW", W.BOOL, W.HWND, W.UINT, W.WPARAM, W.LPARAM)
set_cursor = native("SetCursorPos", W.BOOL, C.c_int, C.c_int)
get_cursor = native("GetCursorPos", W.BOOL, C.POINTER(W.POINT))
mouse = native("mouse_event", None, W.DWORD, W.DWORD, W.DWORD, W.DWORD, C.c_size_t)
find = native("FindWindowW", W.HWND, W.LPCWSTR, W.LPCWSTR)


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def settings(pid):
    matches = []

    @ENUM
    def visit(hwnd, _):
        actual = W.DWORD()
        owner(hwnd, C.byref(actual))
        if actual.value == pid and visible(hwnd) and style(hwnd, -16) & 0xC00000 == 0xC00000:
            bounds = W.RECT()
            if rect(hwnd, C.byref(bounds)) and bounds.right - bounds.left >= 400:
                matches.append(hwnd)
        return True

    enum(visit, 0)
    if len(matches) > 1:
        raise AssertionError("More than one visible titled window belongs to the tested process")
    return matches[0] if matches else None


def wait(test, reason):
    deadline = time.perf_counter() + 10
    while True:
        ui.update()
        value = test()
        if value:
            return value
        if time.perf_counter() >= deadline:
            raise TimeoutError(reason)
        time.sleep(0.001)


if hasattr(u, "SetProcessDpiAwarenessContext"):
    native("SetProcessDpiAwarenessContext", W.BOOL, W.HANDLE)(W.HANDLE(-4))
identifier = "local.inkpaw.closecheck." + uuid.uuid4().hex
target = ROOT / "build/close-check-windows"
env = dict(os.environ, TAURI_CONFIG=json.dumps({"identifier": identifier}), CARGO_TARGET_DIR=str(target))
subprocess.run(["cargo", "build", "--locked", "--features", "custom-protocol"],
               cwd=ROOT / "companion/win", env=env, check=True)
built = target / "debug/inkpaw.exe"
if identifier.encode("ascii") not in built.read_bytes():
    raise RuntimeError("Build identity is not isolated; refusing to launch")
ui = tk.Tk()
ui.title("InkPaw test receiver")
ui.geometry("180x120")
ui.overrideredirect(True)
received = []
ui.bind("<ButtonPress-1>", lambda _: received.append(time.perf_counter()))
ui.update()
receiver = top(ui.winfo_id(), 2)
cursor = W.POINT()
get_cursor(C.byref(cursor))
with tempfile.TemporaryDirectory(prefix="inkpaw-close-") as tmp:
    exe = Path(tmp) / "InkPawCloseTest.exe"
    shutil.copy2(built, exe)
    process = subprocess.Popen([exe])
    try:
        wait(lambda: find(identifier + "-sic", identifier + "-siw"), "isolated instance failed to initialize")
        initial = None
        samples = []
        for n in range(24):
            subprocess.run([exe], timeout=10, check=True)  # actual single-instance reopen route
            pane = wait(lambda: settings(process.pid), "native settings did not open")
            if initial is not None and pane != initial:
                raise AssertionError("Settings HWND changed during reopen")
            initial = pane
            bounds = W.RECT()
            require(rect(pane, C.byref(bounds)), "could not read the settings frame")
            point = W.POINT((bounds.left + bounds.right) // 2, (bounds.top + bounds.bottom) // 2)
            require(place(receiver, pane, point.x - 90, point.y - 60, 180, 120, 0x10),
                    "could not position the receiver")  # SWP_NOACTIVATE
            wait(lambda: top(hit(point), 2) == pane, "test settings do not own the input point")
            start = time.perf_counter()
            require(post(pane, 0x112, 0xF060, 0), "could not request native close")  # WM_SYSCOMMAND / SC_CLOSE
            wait(lambda: not visible(pane) and top(hit(point), 2) == receiver, "lower window still blocked")
            if top(hit(point), 2) != receiver:
                raise RuntimeError("Test point no longer belongs to receiver; no click sent")
            require(set_cursor(point.x, point.y), "could not position pointer")
            actual = W.POINT()
            require(get_cursor(C.byref(actual)) and (actual.x, actual.y) == (point.x, point.y)
                    and top(hit(actual), 2) == receiver, "input point changed; no click sent")
            mouse(2, 0, 0, 0, 0)
            mouse(4, 0, 0, 0, 0)
            wait(lambda: len(received) == n + 1, "underlying native window missed click")
            samples.append((received[-1] - start) * 1000)
        p95 = sorted(samples)[22]
        print(f"Actual receiver mouseDown N=24 median={statistics.median(samples):.1f} p95={p95:.1f} max={max(samples):.1f} ms")
        require(p95 < 200 and max(samples) < 1000, "real click latency exceeded p95 200 ms or maximum 1 s")
    finally:
        process.terminate()
        process.wait(timeout=10)
        set_cursor(cursor.x, cursor.y)
        ui.destroy()
        for scope in ("APPDATA", "LOCALAPPDATA"):
            isolated_data = Path(os.environ[scope]) / identifier
            if isolated_data.exists():
                shutil.rmtree(isolated_data, ignore_errors=True)
