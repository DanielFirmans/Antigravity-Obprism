"""
sigill_handler.py - Preserves LD_PRELOAD SIGILL handler for liblse_compat.so by skipping Go rt_sigaction for SIGILL (4).
"""
import sys
import os
from typing import Tuple, Dict, Any

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PATCHES_ROOT = os.path.dirname(os.path.dirname(SCRIPT_DIR))
sys.path.insert(0, os.path.join(PATCHES_ROOT, "engine"))

import byte_replacer

TARGET = bytes.fromhex("e00740f9e10b40f9e20f40f9e31340f9c81080d2010000d4e02b00b9c0035fd6")
REPLACEMENT = bytes.fromhex("e08740a9e28f41a91f1000f1c81080d240000054010000d4ff2b00b9c0035fd6")
EXPECTED_COUNTS = (1, 2)

# Prevent Go runtime.rtsigprocmask from ever blocking SIGILL (signal 4, bit 3, mask ~8).
TARGET_PROCMASK = bytes.fromhex("e00b80b9e10b40f9e20f40f9e32380b9e81080d2010000d41ffc3fb163000054e0031faa000000f9c0035fd6")
REPLACEMENT_PROCMASK = bytes.fromhex("e00b80b9e10b41a9e32380b9a10000b4290040f929f97c92e90b00f9e1430091e81080d2010000d4c0035fd6")

# Prevent C++ pre-clone rt_sigprocmask from blocking SIGILL (mov x8, #-1 -> mov x8, #-9).
TARGET_CLONE_PROCMASK = bytes.fromhex("08008092e1430491e263049103018052e0031faae88b00f9e8108052010000d4")
REPLACEMENT_CLONE_PROCMASK = bytes.fromhex("08018092e1430491e263049103018052e0031faae88b00f9e8108052010000d4")

def apply(data: bytearray, verify: bool = False, dry_run: bool = False, allow_missing: bool = False) -> Tuple[bool, Dict[str, Any]]:
    raw_offsets = byte_replacer.find_offsets(data, TARGET)
    pat_offsets = byte_replacer.find_offsets(data, REPLACEMENT)
    raw_procmask = byte_replacer.find_offsets(data, TARGET_PROCMASK)
    pat_procmask = byte_replacer.find_offsets(data, REPLACEMENT_PROCMASK)
    raw_clone = byte_replacer.find_offsets(data, TARGET_CLONE_PROCMASK)
    pat_clone = byte_replacer.find_offsets(data, REPLACEMENT_CLONE_PROCMASK)
    
    total = len(raw_offsets) + len(pat_offsets)
    total_procmask = len(raw_procmask) + len(pat_procmask)
    total_clone = len(raw_clone) + len(pat_clone)
    info = {
        "name": "sigill",
        "expected": list(EXPECTED_COUNTS),
        "raw_count": len(raw_offsets),
        "patched_count": len(pat_offsets),
        "raw_offsets": [hex(x) for x in raw_offsets],
        "patched_offsets": [hex(x) for x in pat_offsets],
        "procmask_raw": [hex(x) for x in raw_procmask],
        "procmask_patched": [hex(x) for x in pat_procmask],
        "clone_raw": [hex(x) for x in raw_clone],
        "clone_patched": [hex(x) for x in pat_clone],
    }

    if total == 0:
        if allow_missing:
            info["status"] = "skipped_missing"
            return True, info
        info["status"] = "missing_signature"
        return False, info

    if total not in EXPECTED_COUNTS:
        info["status"] = f"unexpected_count_{total}"
        return False, info

    if total_procmask != 1 and not allow_missing:
        info["status"] = f"procmask_unexpected_count_{total_procmask}"
        return False, info

    if total_clone != 1 and not allow_missing:
        info["status"] = f"clone_unexpected_count_{total_clone}"
        return False, info

    if verify:
        ok = (len(raw_offsets) == 0 and len(pat_offsets) in EXPECTED_COUNTS
              and (total_procmask == 0 and allow_missing or (len(raw_procmask) == 0 and len(pat_procmask) == 1))
              and (total_clone == 0 and allow_missing or (len(raw_clone) == 0 and len(pat_clone) == 1)))
        info["status"] = "verified" if ok else "unverified"
        return ok, info

    if len(raw_offsets) == 0 and len(raw_procmask) == 0 and len(raw_clone) == 0:
        info["status"] = "already_patched"
        return True, info

    if not dry_run:
        for off in raw_offsets:
            data[off:off + len(REPLACEMENT)] = REPLACEMENT
        for off in raw_procmask:
            data[off:off + len(REPLACEMENT_PROCMASK)] = REPLACEMENT_PROCMASK
        for off in raw_clone:
            data[off:off + len(REPLACEMENT_CLONE_PROCMASK)] = REPLACEMENT_CLONE_PROCMASK
        info["status"] = "patched"
    else:
        info["status"] = "dry_run"

    return True, info
