---
layout: default
title: "Linux Server (c2_server_linux.py)"
---
`c2_server_linux.py` is the Linux-hosted variant of the Yakuza C2 server. It is functionally identical to `c2_server.py` — same `C2Handler` class, same endpoints, same operator commands — with a few Linux-oriented differences described below. For the full architectural walkthrough, see [Windows Server (c2_server.py)](Windows-Server-%28c2_server.py%29.html) and [Architecture & Communication Protocol](Architecture-%26-Communication-Protocol.html).

---

## File Overview

| Attribute | Value |
|---|---|
| **File** | `c2_server_linux.py` |
| **Platform** | Linux (Ubuntu 20.04+, Debian, Arch) |
| **Entry point** | `python3 c2_server_linux.py` or `./c2_server_linux.py` |
| **Shebang** | `#!/usr/bin/env python3` — directly executable after `chmod +x` |
| **Core class** | `C2Handler(BaseHTTPRequestHandler)` |
| **Server type** | `ThreadingHTTPServer((BIND_ADDR, PORT), C2Handler)` |
| **Author** | Davood Yahay (D.Yakuza) |

---

## Differences from `c2_server.py`

The two server scripts share ~95% of their code. The meaningful differences:

| Aspect | `c2_server_linux.py` | `c2_server.py` |
|---|---|---|
| Shebang | `#!/usr/bin/env python3` present | Absent (launched via `python c2_server.py`) |
| `SHELL` fallback | Imports `SHELL` from `settings.py` and runs it when `platform.system()` returns an unrecognized OS (defaults to bash) | Same logic; the Linux file is the reference implementation |
| `LOG` import | Imports `LOG` explicitly from `settings.py` for the `pwned.log` path | Same |
| Intended host | Linux operator machines / cloud VPS | Windows operator machines |

Everything else — `do_GET`, `do_POST`, `do_PUT`, `handle_post_data`, `get_new_client`, the `server ...` command set, global state variables, and the startup sequence — is the same code. See [Windows Server (c2_server.py)](Windows-Server-%28c2_server.py%29.html) for the detailed method-by-method breakdown.

---

## Startup Sequence

Identical to the Windows variant:

1. **Global state** — `activeClient = 1`, `clientAccount = ""`, `clientHostname = ""`, `pwnedId = 0`, `pwnedDict = {}`, `cwd = "~"`
2. **Staging directories** — `INCOMING` and `OUTGOING` created via `mkdir()` if missing
3. **Server instantiation** — `ThreadingHTTPServer` binds `(BIND_ADDR, PORT)`
4. **Banner** — `[+] Waiting for a new Connection...`
5. **Main loop** — `server.serve_forever()` until `KeyboardInterrupt`, then `server.shutdown()` and a goodbye banner

---

## `C2Handler` Summary

The handler masquerades as `Apache/4.6.2 (CentOS)` via `server_version` / `sys_version` overrides and implements:

| Method | Routes handled | Behavior |
|---|---|---|
| `do_GET` | `CMD_REQUEST` (`/book?isbn=`), `FILE_REQUEST` (`/author?name=`) | Client registration/polling + operator prompt; encrypted file download |
| `do_POST` | `RESPONSE` (`/inventory`), `CWD_RESPONSE` (`/title`) | Prints decrypted command output; updates `cwd` |
| `do_PUT` | `FILE_SEND` (`/reviews/<enc_name>`) | Decrypts filename + body, writes to `INCOMING/` |
| `handle_post_data` | — | Strips `index=`, `unquote_plus()`, `cipher.decrypt()` |
| `http_response` | — | `send_response()` + `end_headers()` wrapper |
| `log_request` | — | No-op override; suppresses default request logging |

Any request to an unrecognized path prints a red warning banner with the source IP and sends no HTTP response.

---

## Operator Prompt & Keep-Alive

The prompt `(clientIp)clientAccount@clientHostname:cwd$ ` is rendered inside `do_GET` while the active client polls. When `INPUT_TIMEOUT` is set in `settings.py`, `inputimeout()` replaces `input()`; on `TimeoutOccurred` the server dispatches `KEEP_ALIVE_CMD` automatically. The inline comment notes Azure kills idle HTTP GET sessions after ~230 seconds on Windows and ~240 on Linux — set `INPUT_TIMEOUT = 225` when hosting on a cloud VPS.

---

## Server Commands

Same command set as the Windows variant — all answered with HTTP `204`:

| Command | Behavior |
|---|---|
| `server show clients` | Lists all sessions in `pwnedDict`; active session printed under "Your Active Sessions" |
| `server control PWNED_ID` | Switches `activeClient` to a valid session ID |
| `server zip FILENAME` | AES-encrypts `OUTGOING/FILENAME` → `FILENAME.zip` (`AESZipFile`, LZMA + `WZ_AES`, `ZIP_PASSWORD`) |
| `server unzip FILENAME` | Extracts an encrypted zip from `INCOMING/` |
| `server list [DIRECTORY]` | `listdir()` on the given path or CWD |
| `server shell` | `platform.system()` → `SHELL_WINDOWS` (cmd), `SHELL_LINUX` (bash), or `SHELL` fallback for unrecognized OS |
| `server exit` | Prints shutdown banner, calls `server.shutdown()` |
| `server help` | Prints the full client/server command reference |

Non-`server` commands are encrypted and sent to the active client with HTTP `200`. See [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html).

---

## `get_new_client()`

Identical logic to the Windows variant:

- `len(pwnedDict) == 1` → full reset: `pwnedDict = {}`, `pwnedId = 0`, `activeClient = 1`
- Otherwise → prints remaining sessions, loops on `input()` until a valid `pwnedId` is chosen, sets `activeClient`, deletes the dead entry, resets `cwd` to `"~"`

Called on `OSError` during command write (lost connection) and after `client kill`.

---

## Global State

| Variable | Initial | Role |
|---|---|---|
| `activeClient` | `1` | `pwnedId` of the session receiving commands |
| `clientAccount` / `clientHostname` | `""` | Parsed from the active client's identity token |
| `pwnedId` | `0` | Monotonic registration counter |
| `pwnedDict` | `{}` | `pwnedId → "account@hostname@epoch"` |
| `cwd` | `"~"` | Active client's last-reported working directory |

---

## Running on Linux

```bash
# Direct execution
chmod +x c2_server_linux.py
./c2_server_linux.py

# Or via interpreter
python3 c2_server_linux.py

# Background (keeps running after logout)
nohup python3 c2_server_linux.py > server.out 2>&1 &
```

Open the listening port in the firewall (`sudo ufw allow 12921/tcp` for the default `PORT`) and ensure `BIND_ADDR`/`PORT` in `settings.py` match your deployment. See [Getting Started & Deployment](Getting-Started-%26-Deployment.html).

---

## Dependencies

Project imports: `cipher` from `encryption.py`; route/config constants from `settings.py` (including `SHELL`, `SHELL_WINDOWS`, `SHELL_LINUX`, `LOG`). Third-party: `colorama`, `inputimeout`, `pyzipper`. Standard library: `http.server`, `os`, `platform`, `urllib.parse`, `datetime`, `sys`.