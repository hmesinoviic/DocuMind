"""Shared by all accounts on a single Uvicorn worker. Restart resets counters."""
from collections import deque
from time import monotonic
from threading import Lock

_calls = deque()
_lock = Lock()

def reserve():
    with _lock:
        now = monotonic()
        while _calls and _calls[0] <= now - 86400:
            _calls.popleft()
        if len(_calls) >= 80 or (len(_calls) >= 5 and _calls[-5] > now - 60):
            return False
        _calls.append(now)
        return True
