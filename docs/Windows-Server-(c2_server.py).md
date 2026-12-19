---
layout: default
title: "Windows Server (c2_server.py)"
---
`c2_server.py` is the Windows-hosted variant of the Yakuza C2 server. It runs a `ThreadingHTTPServer` that accepts encrypted check-ins from agents, presents an interactive operator prompt, and handles command dispatch, file transfers, and session management. It shares its entire architecture with the Linux variant — see [Linux Server (c2_server_linux.py)](Linux-Server-%28c2_server_linux.py%29.html) for the differences.

---

## File Overview

| Attribute | Value |
|---|---|
| **File** | `c2_server.py` |
| **Platform** | Windows 10+ (also runs on Linux; `c2_server_linux.py` is the maintained Linux variant) |
| **Entry point** | `python c2_server.py` |
| **Core class** | `C2Handler(BaseHTTPRequestHandler)` |
| **Server type** | `ThreadingHTTPServer((BIND_ADDR, PORT), C2Handler)` |
| **Author** | Davood Yahay (D.Yakuza) |

---

## Startup Sequence

When the script runs, the module-level code executes in this order:

1. **Global state initialization** — `activeClient = 1`, `clientAccount = ""`, `clientHostname = ""`, `pwnedId = 0`, `pwnedDict = {}`, `cwd = "~"`
2. **Staging directories** — `INCOMING` and `OUTGOING` are created via `mkdir()` if they don't already exist
3. **Server instantiation** — `ThreadingHTTPServer` binds to `(BIND_ADDR, PORT)` from `settings.py`
4. **Banner** — prints `[+] Waiting for a new Connection...`
5. **Main loop** — `server.serve_forever()` runs until `KeyboardInterrupt` or `server exit`, then `server.shutdown()` is called and a goodbye banner prints

---

## `C2Handler` Class

The request handler subclasses `BaseHTTPRequestHandler` and overrides the version banner to masquerade as Apache:

```python
server_version = "Apache/4.6.2"
sys_version = "(CentOS)"
```

### `do_GET()`

Handles all GET requests. Three branches:

| Path | Behavior |
|---|---|
| `CMD_REQUEST` (`/book?isbn=`) | Decrypts the identity token, registers new clients in `pwnedDict` (reply `404` + log to `pwned.log`), blocks on the operator prompt for the active client (reply `200` + encrypted command, or `204` after `server ...` commands), or replies `404` to inactive clients |
| `FILE_REQUEST` (`/author?name=`) | Decrypts the requested filepath, reads the file, replies `200` with `cipher.encrypt(file bytes)`; `404` if missing |
| Anything else | Prints a red warning banner with the source IP — no HTTP response is sent |

The operator prompt is rendered inline inside `do_GET` as `(clientIp)clientAccount@clientHostname:cwd$ `. When `INPUT_TIMEOUT` is set, `inputimeout()` replaces `input()` and a timeout dispatches `KEEP_ALIVE_CMD` instead — this prevents cloud platforms (Azure kills idle HTTP sessions around 230–240 seconds) from dropping the connection.

### `do_POST()`

| Path | Behavior |
|---|---|
| `RESPONSE` (`/inventory`) | Calls `handle_post_data()` and prints the decrypted command output |
| `CWD_RESPONSE` (`/title`) | Calls `handle_post_data()` and stores the result in the global `cwd` |
| Anything else | Warning banner, no response |

### `do_PUT()`

Handles uploads to `FILE_SEND` (`/reviews/<encrypted_filename>`):

1. Replies `200`
2. Decrypts the filename from the URL path
3. Reads exactly `Content-Length` bytes from `self.rfile`
4. Decrypts the body and writes it to `INCOMING/<filename>`

### `handle_post_data()`

Shared decoder for POST bodies. Reverses the client's encoding in order:

1. Reply `200`
2. Read `Content-Length` bytes
3. Strip the `index=` prefix (`RESPONSE_KEY`)
4. `unquote_plus()` — URL-decode
5. `cipher.decrypt()` → UTF-8 string

### `http_response(code)` and `log_request()`

`http_response()` is a thin wrapper around `send_response()` + `end_headers()`. `log_request()` is overridden to a no-op so `BaseHTTPRequestHandler` never prints request lines to the console — logging goes to `pwned.log` instead.

---

## Server Commands

Commands typed at the operator prompt that start with `server ` are executed locally and answered with HTTP `204` (no client action needed):

| Command | Implementation |
|---|---|
| `server show clients` | Iterates `pwnedDict`, prints all sessions; the active session prints last under "Your Active Sessions" |
| `server control PWNED_ID` | Validates the ID against `pwnedDict` and sets `activeClient`; prints "Waiting for ... to Wake up." |
| `server zip FILENAME` | AES-encrypts `OUTGOING/FILENAME` into `FILENAME.zip` via `AESZipFile` (LZMA + `WZ_AES`, password `ZIP_PASSWORD`) |
| `server unzip FILENAME` | Extracts an encrypted zip from `INCOMING` using `ZIP_PASSWORD` |
| `server list [DIRECTORY]` | `listdir()` on the given directory, or CWD if omitted |
| `server shell` | Detects OS via `platform.system()` and spawns `SHELL_WINDOWS` (cmd) or `SHELL_LINUX` (bash); `Ctrl+D`/`exit` returns |
| `server exit` | Prints shutdown banner and calls `server.shutdown()` |
| `server help` | Prints the full client/server command reference |

Any command not starting with `server ` is encrypted and sent to the active client with HTTP `200`. See [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html) for the `client ...` command set.

---

## `get_new_client()`

Called when the active client is lost (`OSError` on write) or killed (`client kill`). Two paths:

- **Only one entry left in `pwnedDict`** → resets everything: `pwnedDict = {}`, `pwnedId = 0`, `activeClient = 1`, prints "Waiting for a new Connection..."
- **Other sessions exist** → prints all sessions except the dead one, loops on `input()` until the operator picks a valid `pwnedId`, then sets `activeClient` and deletes the old entry

`cwd` is always reset to `"~"` on session switch.

---

## Global State

| Variable | Initial | Role |
|---|---|---|
| `activeClient` | `1` | `pwnedId` of the session receiving commands |
| `clientAccount` / `clientHostname` | `""` | Parsed from the active client's identity token |
| `pwnedId` | `0` | Monotonic counter; incremented per new registration |
| `pwnedDict` | `{}` | `pwnedId → "account@hostname@epoch"` for all live agents |
| `cwd` | `"~"` | Active client's last-reported working directory (drives the prompt) |

---

## Error Handling

| Situation | Behavior |
|---|---|
| `OSError` writing command to client | Prints "Lost Connection", calls `get_new_client()` |
| `KeyboardInterrupt` during send | Prints interruption message, `exit()` |
| `KeyboardInterrupt` on `serve_forever()` | Shutdown banner + `server.shutdown()` |
| Unknown GET/POST/PUT path | Red warning banner with source IP; no HTTP response |
| Missing file on `FILE_REQUEST` | `404` to client + console message |
| Bad `server control` ID | Error message pointing to `server show clients` |

---

## Dependencies

Imports from the project: `cipher` from `encryption.py`, and all route/config constants from `settings.py`. Third-party: `colorama` (colored output), `inputimeout` (timed prompt), `pyzipper` (AES zip). Standard library: `http.server`, `os`, `platform`, `urllib.parse`, `datetime`, `sys`.
