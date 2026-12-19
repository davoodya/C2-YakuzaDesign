---
layout: default
title: "Compiled Binaries (BuildVersions)"
---
The `BuildVersions/` directory ships prebuilt, ready-to-deploy binaries of the Yakuza C2 server and agents — so the framework can be dropped onto a target or operator host without installing Python or any dependencies. This page covers what's included, how the binaries were built, and their limitations.

---

## Directory Layout

```
BuildVersions/
└── Version 1.0.0/
    ├── Linux/
    │   ├── c2_server_linux           # Server ELF binary
    │   ├── c2_server_linux_upx       # UPX-compressed server
    │   ├── linux_client_gui          # GUI agent ELF binary
    │   ├── linux_client_gui_upx      # UPX-compressed GUI agent
    │   ├── linux_client_headless     # Headless agent ELF binary
    │   └── linux_client_headless_upx # UPX-compressed headless agent
    └── Windows/
        ├── win_client.exe            # Console build (shows window)
        ├── win_client_noconsole.exe  # Stealth build (no window)
        └── win_client_upx.exe        # UPX-compressed variant
```

> **Note:** `BuildVersions/` contains binary artifacts and may not appear in source-only views of the repository. If the directory is absent from your clone, rebuild from source — see [Getting Started & Deployment](Getting-Started-%26-Deployment.html).

---

## How the Binaries Were Built

All binaries are produced with **PyInstaller** in `--onefile` mode, which bundles the Python interpreter, all dependencies (`requests`, `cryptography`, `pyzipper`, `pynput`, `pillow`, etc.), and the frozen `settings.py`/`encryption.py` modules into a single executable.

| Variant | Build flags | Trade-off |
|---|---|---|
| Standard | `pyinstaller --onefile <script>` | Larger file, fastest startup |
| `noconsole` (Windows) | `--onefile --noconsole` | No console window — runs silently in the background |
| `upx` | `--onefile --upx-dir=<path>` | ~40–60% smaller; slightly slower startup (decompresses at runtime); **higher AV detection rate** |

The Windows build also uses the provided `win_client.spec` spec file. See [Getting Started & Deployment](Getting-Started-%26-Deployment.html) for the full build commands, including Docker-based cross-compilation.

---

## Frozen Configuration

**Critical:** every value in `settings.py` is compiled into the binary at build time. The shipped Version 1.0.0 binaries are configured for **localhost testing**:

| Frozen setting | Shipped value | Consequence |
|---|---|---|
| `C2_SERVER` | `localhost` / `127.0.0.1` | Agents only reach a server on the **same machine** |
| `PORT` | `12921` | Server and agents must both use this port |
| `KEY` | `"U can't touch this!"` | Default key — anyone with the repo can decrypt traffic |
| `DELAY` | `3` | 3-second poll interval |

To deploy against a real server you **must rebuild** with an updated `settings.py` — editing the file after compilation has no effect on existing binaries:

```bash
# 1. Edit settings.py: C2_SERVER, KEY, PORT, ZIP_PASSWORD
# 2. Rebuild
pyinstaller --onefile --noconsole --name win_client win_client.py
```

See [Configuration (settings.py)](Configuration-%28settings.py%29.html) for the pre-deployment checklist.

---

## Usage

### Linux binaries

```bash
chmod +x c2_server_linux linux_client_headless
./c2_server_linux          # operator host
./linux_client_headless    # target host
```

### Windows binaries

```cmd
win_client.exe             # visible console — for debugging
win_client_noconsole.exe   # silent — for deployment
```

No installation needed; the binaries are self-contained. On first run the agent immediately begins polling `http://<C2_SERVER>:<PORT>/book?isbn=` and registers with the server — see [Architecture & Communication Protocol](Architecture-%26-Communication-Protocol.html).

---

## Limitations & Warnings

| Issue | Detail |
|---|---|
| **AV detection** | PyInstaller onefile binaries — especially UPX-packed and `noconsole` builds — are frequently flagged by Windows Defender and other AV. Test in a lab first |
| **Key extraction** | PyInstaller archives are trivially unpackable (`pyinstxtractor`); the hardcoded `KEY` and `ZIP_PASSWORD` can be recovered from any shipped binary |
| **Architecture lock** | Linux ELF binaries only run on matching architectures (x86_64); Windows `.exe` needs Windows 10+ |
| **No auto-update** | Binaries never self-update — redeploy manually after any code or config change |
| **Version skew** | A binary built from an older commit may be incompatible with a newer server if routes or `KEY` changed |

For capability details per binary, see [Windows Client (win_client.py)](Windows-Client-%28win_client.py%29.html), [Linux Clients (GUI & Headless)](Linux-Clients-%28GUI-%26-Headless%29.html), and [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html).