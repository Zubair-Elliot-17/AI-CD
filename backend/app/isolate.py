# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

"""Parses PDF and DOCX uploads in a child process that can be killed.

Both libraries have inputs that take unbounded time or memory within any size limit.
"""

import multiprocessing
import os
import sys
import threading
from pathlib import PurePath

from app.files import FileError, extract_text

EXTRACT_SECONDS = 15.0
QUEUE_SECONDS = 5.0
MEMORY_HEADROOM = 1_000_000_000
_slots = threading.BoundedSemaphore(2)
# Never plain fork: the server has threads (torch), and a forked child can deadlock on their locks.
_context = multiprocessing.get_context("forkserver" if sys.platform == "linux" else "spawn")
if sys.platform == "linux":
    _context.set_forkserver_preload(["app.files"])


class Busy(RuntimeError):
    """Every extraction slot stayed taken."""


def extract_isolated(filename: str, data: bytes, max_chars: int) -> str:
    """`extract_text`, under a time limit and (on Linux) a memory limit."""
    if PurePath(filename).suffix.lower() not in (".pdf", ".docx"):
        return extract_text(filename, data, max_chars)
    if not _slots.acquire(timeout=QUEUE_SECONDS):
        raise Busy("Too many files are being read. Try again shortly.")
    try:
        ok, value = _run(_extract_child, (filename, data, max_chars))
    finally:
        _slots.release()
    if not ok:
        raise FileError(value)
    return value


def _run(target, args: tuple) -> tuple[bool, str]:
    receiver, sender = _context.Pipe(duplex=False)
    child = _context.Process(target=target, args=(sender, *args), daemon=True)
    too_complex = False, "That file is too complex to read. Paste the text instead."
    try:
        child.start()
        sender.close()  # so a child that dies reads as end-of-file
        return receiver.recv() if receiver.poll(EXTRACT_SECONDS) else too_complex
    except (EOFError, OSError):  # died before or during the reply
        return too_complex
    finally:
        if child.pid is not None:
            child.kill()
            child.join()
        receiver.close()


def _extract_child(sender, filename: str, data: bytes, max_chars: int) -> None:
    _limit_memory()
    try:
        sender.send((True, extract_text(filename, data, max_chars)))
    except FileError as exc:
        sender.send((False, str(exc)))


def _limit_memory() -> None:
    """Cap this process's address space. Linux only: macOS does not enforce it."""
    if sys.platform != "linux":
        return
    import resource

    with open("/proc/self/statm") as statm:
        used = int(statm.read().split()[0]) * os.sysconf("SC_PAGE_SIZE")
    hard = resource.getrlimit(resource.RLIMIT_AS)[1]
    limit = used + MEMORY_HEADROOM
    if hard != resource.RLIM_INFINITY:
        limit = min(limit, hard)
    resource.setrlimit(resource.RLIMIT_AS, (limit, hard))
