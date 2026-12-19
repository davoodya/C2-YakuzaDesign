---
layout: default
title: "Helper Scripts (miscs)"
---
The `miscs/` directory contains four small helper scripts used during development and lab deployment of the Yakuza C2 framework. They are not part of the C2 protocol itself — they automate file copying, multi-user agent launching, and directory synchronization in the author's test environment.

---

## Directory Contents

| File | Type | Purpose |
|---|---|---|
| `cp_files.sh` | Bash | Copy C2 Python sources from a shared VM folder into the working directory |
| `start6.sh` | Bash | Launch the client under multiple local user accounts simultaneously |
| `sync_files.py` | Python | Mirror a directory tree, copying only new/changed files |
| `sync.bat` | Batch | Windows wrapper that invokes `sync_files.py` |

---

## `cp_files.sh`

A three-step convenience script for pulling the latest C2 sources out of a VMware shared folder (`/mnt/hgfs/`) into the current directory:

```bash
# Copy all python files of C2 to current directory
cp /mnt/hgfs/H-Files/Repo/C2_py/[c,e,l,s]*.py .

# Convert linux client to unix version, because linux client have shebang
dos2unix l*.py

# Give Permission to davoodya user
chown daya:daya *.py
```

| Step | Detail |
|---|---|
| `cp ... [c,e,l,s]*.py` | Copies files starting with `c`, `e`, `l`, or `s` — i.e. `c2_server*.py`, `encryption.py`, `linux_client*.py`, `settings.py` |
| `dos2unix l*.py` | Fixes CRLF line endings on the Linux clients so their `#!/usr/bin/env python3` shebang executes correctly |
| `chown daya:daya` | Reassigns ownership to the `daya` user after copying from the shared mount |

Environment-specific: the source path `/mnt/hgfs/H-Files/Repo/C2_py/` is the author's VM shared folder — adjust it for your own setup.

---

## `start6.sh`

Launches the C2 client as four different local users in parallel — used to test multi-session handling (`pwnedDict`, `server control`) on a single lab machine:

```bash
#!/bin/bash

users=("davoodya" "korosh" "daria" "aria")

for user in "${users[@]}"
do
    sudo -u "$user" python3 ./c2_client.py &
done
```

Each spawned process registers as a separate session on the server (distinct `username@hostname@epoch` tokens), letting the operator practice switching between four `pwnedId`s without four separate victim machines.

Notes:

- References `./c2_client.py` — an older/renamed client filename; point it at `linux_client_gui.py` or `linux_client_headless.py` for current code
- Requires the listed users to exist and `sudo` privileges
- The final `wait` is commented out, so the script returns immediately while agents run in the background

---

## `sync_files.py`

A minimal one-way directory sync utility — walks a source tree and copies files to a destination only when missing or newer (mtime comparison):

```python
if not dst_file.exists() or os.path.getmtime(src_file) > os.path.getmtime(dst_file):
    shutil.copy2(src_file, dst_file)
```

| Function | Role |
|---|---|
| `sync_directories(src_dir, dst_dir)` | Recursively mirrors `src_dir` into `dst_dir`; creates missing subdirectories; `shutil.copy2` preserves metadata |
| `main()` | Hardcoded paths, prints elapsed time |

The shipped `main()` is configured for the author's machine:

```python
src_dir = "/"
dst_dir = "H:\Repo\C2_py\outcoming"
```

> **Warning:** `src_dir = "/"` means "sync the entire filesystem root" — on Linux this would attempt to copy the whole drive. The commented-out `input()` lines show it originally took paths interactively. Always set explicit paths before running.

---

## `sync.bat`

One-line Windows wrapper for `sync_files.py`:

```bat
@echo off
python H:\Repo\C2_py\sync_files.py
```

Exists so the sync can be triggered by double-click or scheduled task on the Windows side of the author's VM setup.

---

## Role in the Framework

These scripts are development/lab tooling only:

- **Not imported** by any server or client code
- **Not required** for deployment — production use only needs the core `.py` files plus `settings.py`/`encryption.py`
- Contain **hardcoded paths and usernames** from the author's environment — treat them as templates, not turnkey tools

For actual deployment instructions, see [Getting Started & Deployment](Getting-Started-%26-Deployment.html); for prebuilt binaries, see [Compiled Binaries (BuildVersions)](Compiled-Binaries-%28BuildVersions%29.html).