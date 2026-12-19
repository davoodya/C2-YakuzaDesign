---
layout: default
title: "Configuration (settings.py)"
---
`settings.py` is the single source of configuration for the entire Yakuza C2 framework. Both server variants and all three clients import constants from it — changing a value here affects every component, so the file must be identical across server and agents at deployment time.

---

## File Overview

| Attribute | Value |
|---|---|
| **File** | `settings.py` |
| **Imported by** | `encryption.py`, `c2_server.py`, `c2_server_linux.py`, `win_client.py`, `linux_client_gui.py`, `linux_client_headless.py` |
| **Sections** | Shared variables → Server-only → Client-only |

---

## Shared Variables (Server + Client)

These constants are used by both sides and **must match** on server and all agents:

| Constant | Default | Purpose |
|---|---|---|
| `PORT` | `12921` | TCP port the server binds and clients connect to |
| `KEY` | `"U can't touch this!"` | Source for the Fernet encryption key — **max 32 characters**; padded by `pad_key()` in `encryption.py` |
| `CMD_REQUEST` | `"/book?isbn="` | GET route clients poll for commands |
| `FILE_REQUEST` | `"/author?name="` | GET route for server→client file downloads |
| `FILE_SEND` | `"/reviews"` | PUT route for client→server file uploads |
| `RESPONSE` | `"/inventory"` | POST route for command output |
| `CWD_RESPONSE` | `"/title"` | POST route for the client's working directory |
| `RESPONSE_KEY` | `"index"` | Form variable name prefixing POSTed output (`index=<enc>`) |
| `ZIP_PASSWORD` | `b"*--->Red_Team_Winning<---*"` | Password for AES-encrypted zip files — **must be `bytes` type** |
| `SHELL` | `"/bin/bash"` | Fallback shell for `server shell` on unrecognized OS |
| `SHELL_LINUX` | `"/bin/bash"` | Shell spawned by `server shell` on Linux |
| `SHELL_WINDOWS` | `"cmd.exe"` | Shell spawned by `server shell` on Windows |

The route constants are deliberately themed as a bookstore API to blend with legitimate web traffic — see [Architecture & Communication Protocol](Architecture-%26-Communication-Protocol.html).

---

## Server-Only Variables

| Constant | Default | Purpose |
|---|---|---|
| `BIND_ADDR` | `""` | Interface the server binds; empty string = all interfaces. Set a specific IP to restrict binding |
| `INPUT_TIMEOUT` | `None` | Seconds the operator prompt waits before auto-dispatching `KEEP_ALIVE_CMD`. Set to `225` on Azure/cloud hosts (idle sessions die ~230–240s); `None` disables |
| `INCOMING` | `"incoming"` | Directory receiving client uploads (`do_PUT` writes here); auto-created at startup |
| `OUTGOING` | `"outgoing"` | Staging directory for files destined to clients (`server zip` reads here); auto-created |
| `KEEP_ALIVE_CMD` | `"whoami"` | Harmless command sent when `inputimeout()` times out — keeps cloud sessions alive |
| `HEADERS` | Chrome 129 UA | HTTP headers sent by clients; the `User-Agent` spoofs Chrome on Windows 10 to avoid blocking |
| `LOG` | `"pwned.log"` | File recording each newly compromised client |

---

## Client-Only Variables

| Constant | Default | Purpose |
|---|---|---|
| `PROXY` | `None` | Optional proxy dict for client requests, e.g. `{"http": "http://127.0.0.1:8080", "https": "http://127.0.0.1:8080"}` for Tor/local proxy routing |
| `C2_SERVER` | `"localhost"` | Server IP/hostname clients connect to — **must be changed before real deployment** (commented examples show `127.0.0.1`, `192.168.10.100`) |
| `DELAY` | `3` | Seconds an inactive/unreachable client sleeps between polls; changeable at runtime via `client delay SECONDS` |

---

## Pre-Deployment Checklist

```python
# Minimum changes before a real engagement:
C2_SERVER = "203.0.113.10"          # your server's reachable address
KEY = "a-different-secret-key"      # change from default; ≤32 chars
ZIP_PASSWORD = b"your-own-password" # change from default
INPUT_TIMEOUT = 225                 # if hosting on Azure/cloud
```

Critical rules:

- **`KEY` must be identical everywhere** — it is baked into `cipher` at import time. Mismatched keys cause `InvalidToken` decryption failures on every request. See [Encryption (encryption.py)](Encryption-%28encryption.py%29.html).
- **`KEY` ≤ 32 characters** — `pad_key()` pads shorter keys to 32 chars before base64 encoding; longer keys break Fernet's key format.
- **`ZIP_PASSWORD` must be `bytes`** — note the `b"..."` prefix; a plain string raises `TypeError` in `pyzipper`.
- **`PORT` must match** on server bind and client connect, and be open in the firewall.
- Rebuild compiled agents after changing `C2_SERVER`, `KEY`, or `PORT` — the values are frozen into the binary. See [Compiled Binaries (BuildVersions)](Compiled-Binaries-%28BuildVersions%29.html).

---

## Commented Alternatives

The file ships with commented-out alternatives you can toggle:

```python
#BIND_ADDR = "192.168.180.1"     # bind to a specific interface
# INPUT_TIMEOUT = 225            # enable cloud keep-alive
#SHELL = "cmd.exe"               # Windows fallback shell
# PROXY = {"http": "http://127.0.0.1:8080", ...}  # Tor routing
#C2_SERVER = "192.168.10.100"    # LAN deployment example
```

---

## Consumers

| Constant(s) | Consumed by |
|---|---|
| `KEY` | `encryption.py` → `cipher` object |
| `PORT`, `BIND_ADDR`, `INCOMING`, `OUTGOING`, `INPUT_TIMEOUT`, `KEEP_ALIVE_CMD`, `LOG`, `SHELL*` | `c2_server.py`, `c2_server_linux.py` |
| `PORT`, `C2_SERVER`, `DELAY`, `PROXY`, `HEADERS`, all route constants, `RESPONSE_KEY`, `ZIP_PASSWORD` | All three clients |
| Route constants, `RESPONSE_KEY`, `ZIP_PASSWORD` | Both servers and clients (shared protocol contract) |