"""
Real-Time File System Watcher using Watchdog.
Monitors raw Excel workbooks, agronomic/lab references, financial configs,
cash ledger, and live block overrides on disk. Automatically triggers the
incremental or full ETL/ML/Cashflow/Excel pipeline and broadcasts live updates
to all connected browser clients over Server-Sent Events (SSE).
"""
from __future__ import annotations

import threading
import time
from pathlib import Path
from typing import Callable, List, Optional

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class RealTimeProjectWatcher(FileSystemEventHandler):
    def __init__(self, on_change_callback: Callable[[str, str], None], debounce_sec: float = 0.75):
        super().__init__()
        self.on_change_callback = on_change_callback
        self.debounce_sec = debounce_sec
        self._timer: Optional[threading.Timer] = None
        self._lock = threading.Lock()
        self._pending_mode: str = "cashflow"
        self._pending_file: str = ""
        self._suppress_until: float = 0.0
        self._observer: Optional[Observer] = None
        self.watched_dirs: List[str] = []

    def suppress_briefly(self, seconds: float = 1.6) -> None:
        with self._lock:
            self._suppress_until = max(self._suppress_until, time.time() + seconds)

    def _classify_event_path(self, path_str: str) -> Optional[str]:
        p = Path(path_str)
        name = p.name
        # Ignore temporary Office lock files, hidden files, and swap files
        if name.startswith("~$") or name.startswith(".") or name.endswith(".tmp"):
            return None

        try:
            rel = p.resolve().relative_to(BASE_DIR.resolve()).as_posix()
        except Exception:
            return None

        if rel.startswith("data/raw/"):
            return "full"
        if rel == "data/cleaned/block_overrides.json":
            return "full"
        if rel in ("config/agronomic_standards.json", "config/raw_column_schema.csv"):
            return "full"
        if rel in ("config/financial_defaults.json", "config/cash_ledger.json"):
            return "cashflow"
        return None

    def _handle_fs_event(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        with self._lock:
            if time.time() < self._suppress_until:
                return

        target_path = getattr(event, "dest_path", None) or event.src_path
        mode = self._classify_event_path(str(target_path))
        if mode is None:
            return

        rel_name = Path(str(target_path)).name
        with self._lock:
            # Upgrade pending mode to 'full' if any raw/agronomic file changed during debounce window
            if self._timer is not None:
                self._timer.cancel()
                if self._pending_mode == "full":
                    mode = "full"
            self._pending_mode = mode
            self._pending_file = rel_name
            self._timer = threading.Timer(self.debounce_sec, self._fire)
            self._timer.daemon = True
            self._timer.start()

    def _fire(self) -> None:
        with self._lock:
            mode = self._pending_mode
            fname = self._pending_file
            self._timer = None
            self._pending_mode = "cashflow"
        self.on_change_callback(mode, f"file_watcher:{fname}")

    def on_modified(self, event: FileSystemEvent) -> None:
        self._handle_fs_event(event)

    def on_created(self, event: FileSystemEvent) -> None:
        self._handle_fs_event(event)

    def on_moved(self, event: FileSystemEvent) -> None:
        self._handle_fs_event(event)

    def start(self) -> None:
        if self._observer is not None:
            return
        obs = Observer()
        watch_targets = [
            BASE_DIR / "data" / "raw" / "field_qaqc",
            BASE_DIR / "data" / "raw" / "references",
            BASE_DIR / "config",
            BASE_DIR / "data" / "cleaned",
        ]
        self.watched_dirs = []
        for folder in watch_targets:
            folder.mkdir(parents=True, exist_ok=True)
            obs.schedule(self, str(folder), recursive=False)
            self.watched_dirs.append(folder.relative_to(BASE_DIR).as_posix())
        obs.daemon = True
        obs.start()
        self._observer = obs

    def stop(self) -> None:
        if self._observer is not None:
            self._observer.stop()
            self._observer.join(timeout=2.0)
            self._observer = None
