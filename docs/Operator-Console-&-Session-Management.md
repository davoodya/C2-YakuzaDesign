---
layout: default
title: "Operator Console & Session Management"
---
The operator console is the interactive command prompt built into both server variants (`c2_server.py` and `c2_server_linux.py`). It is not a separate process — the prompt is rendered inside `C2Handler.do_GET` while the active client polls for a command. This page explains how the prompt works, how sessions are tracked, and how to switch between compromised hosts.

---

## How the Prompt Works

When the active client sends `GET /book?isbn=<enc_identity>`, `do_GET` decrypts the token, confirms the client is `activeClient`, and then blocks on an input call:

```python
(clientIp)clientAccount@clientHostname:cwd$
```

| Prompt element | Source |
|---|---|
| `clientIp` | `self.client_address[0]` — the connecting IP |
| `clientAccount` | `username` field of the decrypted identity token |
| `clientHostname` | `hostname` field of the decrypted identity token |
| `cwd` | Global `cwd` variable, updated by the client's `POST /title` reports |

The HTTP request stays open until the operator types a command. What happens next depends on the command prefix:

- `server ...` → executed locally on the operator host, client gets HTTP `204`
- `client ...` or a bare OS command → encrypted and sent to the agent with HTTP `200`

Because the prompt lives inside the request handler, a slow operator delays that client's HTTP response. On cloud hosts this can kill the session — see Keep-Alive below.

---

## Session State

All session state lives in module-level globals shared by every handler thread:

| Variable | Type | Role |
|---|---|---|
| `pwnedDict` | `dict[int, str]` | All registered agents: `pwnedId → "account@hostname@epoch"` |
| `activeClient` | `int` | The `pwnedId` currently receiving commands (starts at `1`) |
| `pwnedId` | `int` | Monotonic counter incremented on each new registration |
| `cwd` | `str` | Active client's last-reported working directory (drives the prompt) |
| `clientAccount` / `clientHostname` | `str` | Parsed identity fields of the active client |

### Registration

A new agent is registered the first time its encrypted identity token arrives at `CMD_REQUEST`:

1. Server replies `404` (registration ACK)
2. `pwnedId` increments; `pwnedDict[pwnedId] = token`
3. Console prints `[+] account@hostname(ip) has been Pwned`
4. A line is appended to `pwned.log` (see [Logging & Runtime Artifacts](Logging-%26-Runtime-Artifacts.html))

The first registered client automatically becomes `activeClient = 1`.

---

## Session Commands

| Command | Behavior |
|---|---|
| `server show clients` | Prints every entry in `pwnedDict` with its `pwnedId`; the active session is listed separately under "Your Active Sessions" |
| `server control PWNED_ID` | Switches `activeClient` to the given ID after validating it exists in `pwnedDict`; prints "Waiting for ... to Wake up." — the switch takes effect on that client's next poll |
| `client kill` | Sent to the active agent, which exits; server then calls `get_new_client()` to pick a replacement session |

Only one session is active at a time. Inactive clients that poll receive `404` and sleep `DELAY` seconds before retrying — they stay registered and can be activated later with `server control`.

---

## `get_new_client()` — Failover

Called automatically when the active client is lost (`OSError` while writing the command response) or killed via `client kill`:

```mermaid
graph TD
    A["Active client lost"] --> B{"len(pwnedDict) == 1?"}
    B -- "Yes" --> C["Full reset:<br/>pwnedDict = {}<br/>pwnedId = 0<br/>activeClient = 1"]
    C --> D["Print: Waiting for a new Connection..."]
    B -- "No" --> E["Print remaining sessions"]
    E --> F["Loop: input() until valid pwnedId"]
    F --> G["activeClient = chosen id<br/>delete dead entry<br/>cwd = '~'"]
```

Key behaviors:

- **Last session dies** → complete state reset; the next agent to register becomes `pwnedId = 1` again
- **Other sessions exist** → operator is shown the surviving sessions and must type a valid `pwnedId`; invalid input re-prompts
- `cwd` always resets to `"~"` on any session switch, since the new client's directory is unknown until its next `CWD_RESPONSE` POST

---

## Keep-Alive on Cloud Hosts

Cloud platforms terminate idle HTTP connections — the code comments note Azure kills idle GET sessions after roughly 230 seconds on Windows and 240 on Linux. Two `settings.py` constants mitigate this:

```python
INPUT_TIMEOUT = 225        # seconds; None disables the feature
KEEP_ALIVE_CMD = "whoami"  # dispatched automatically on timeout
```

With `INPUT_TIMEOUT` set, the prompt uses `inputimeout()` instead of `input()`. If the operator doesn't type within the window, `TimeoutOccurred` is caught and `KEEP_ALIVE_CMD` is sent to the client — generating just enough traffic to keep the session alive. See [Configuration (settings.py)](Configuration-%28settings.py%29.html).

---

## Operator Command Reference

Commands typed at the prompt fall into three groups:

### `server` commands (local, HTTP 204)

| Command | Purpose |
|---|---|
| `server show clients` | List all sessions |
| `server control PWNED_ID` | Switch active session |
| `server zip FILENAME` | AES-zip a file in `outgoing/` before download |
| `server unzip FILENAME` | Extract an AES-zip in `incoming/` |
| `server list [DIR]` | List a server-side directory |
| `server shell` | Spawn a local cmd/bash shell on the operator host |
| `server exit` | Shut down the C2 server |
| `server help` | Print the full command reference |

### `client` commands (sent to agent, HTTP 200)

Framework-level agent instructions — `client download`, `client upload`, `client zip`, `client unzip`, `client kill`, plus platform-specific capabilities like keylogging, screenshots, clipboard, and background jobs. Full reference: [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html).

### Bare OS commands

Anything without a prefix is passed through to the active agent and executed in its shell (`cmd` on Windows, `bash`/`sh` on Linux). Output returns via `POST /inventory` and prints on the console.

---

## Concurrency Notes

- `ThreadingHTTPServer` handles each request in its own thread, so multiple agents can poll simultaneously
- There is **no locking** around `pwnedDict`/`activeClient` — the design assumes a single operator and relies on CPython's GIL for dict operation atomicity
- The operator prompt only exists for the active client's request thread; other clients' threads just reply `404` and return
