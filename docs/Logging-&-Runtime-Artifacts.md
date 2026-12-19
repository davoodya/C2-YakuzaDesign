---
layout: default
title: "Logging & Runtime Artifacts"
---
This page catalogs every file and directory the Yakuza C2 framework creates at runtime — on the server, on agents, and in logs. These artifacts matter for two reasons: operators need them for exfiltration and session tracking, and defenders/forensic analysts can use them as indicators of compromise.

---

## Server-Side Artifacts

### `pwned.log`

| Attribute | Value |
|---|---|
| **Path** | `LOG` constant in `settings.py` (default `"pwned.log"`), relative to server CWD |
| **Created by** | `C2Handler.do_GET` on new client registration |
| **Format** | One line per compromised host |

Each time an unknown identity token arrives at `CMD_REQUEST`, the server appends a line recording the event — the client's account, hostname, source IP, and a timestamp (via `datetime`). The log is append-only; it is never rotated or cleaned by the framework.

Example content:

```
account@hostname compromised from 192.168.1.50 at 2026-12-19 14:32:07
```

### `incoming/`

| Attribute | Value |
|---|---|
| **Path** | `INCOMING` constant (default `"incoming"`), relative to server CWD |
| **Created by** | `mkdir()` at server startup if missing |
| **Written by** | `C2Handler.do_PUT` — every `client upload` lands here |

Files uploaded by agents via `PUT /reviews/<enc_filename>` are decrypted and written into this directory under their original filename. `server unzip` also reads encrypted archives from here.

### `outgoing/`

| Attribute | Value |
|---|---|
| **Path** | `OUTGOING` constant (default `"outgoing"`), relative to server CWD |
| **Created by** | `mkdir()` at server startup if missing |
| **Used by** | `server zip` — reads files from here to create AES-encrypted archives |

Staging area for files the operator intends to push to agents. The typical flow: drop a tool into `outgoing/` → `server zip tool.exe` → `client download tool.exe.zip` → `client unzip tool.exe.zip`.

---

## Agent-Side Artifacts

All agent artifacts are written to the agent's **current working directory** — the same `cwd` reported back to the server prompt. They persist until manually deleted or exfiltrated.

| File | Created by | Contents |
|---|---|---|
| `Job_N.txt` | `COMMAND &` (background jobs) | stdout/stderr of the backgrounded `Popen` process; `N` increments per job |
| `clipboard_N.txt` | `client get clipboard` | Dumped clipboard contents; `N` increments per capture |
| `Keys.log` | `client keylog off` | Accumulated keystrokes with readable substitutions (enter/space/shift/backspace rendered as tokens) |
| `screenshot_N.png` | `client screenshot` | Full multi-monitor capture via `ImageGrab.grab(all_screens=True)` |
| `*.zip` | `client zip` | AES-encrypted archive (`WZ_AES` + LZMA, `ZIP_PASSWORD`) |

Counters (`jobCount`, `clipCount`, `shoutCount`) reset to zero each time the agent restarts — so artifact numbering can collide/overwrite across sessions.

### Exfiltration Note

None of these files reach the server automatically. The operator must explicitly run `client upload FILENAME` for each artifact, after which it appears in `incoming/`. See [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html).

---

## Artifact Lifecycle

```mermaid
graph LR
    subgraph Agent["Agent Host (CWD)"]
        CMD["client commands"] --> ART["Job_N.txt<br/>clipboard_N.txt<br/>Keys.log<br/>screenshot_N.png<br/>*.zip"]
    end

    subgraph Server["Server Host"]
        ART -- "client upload<br/>PUT /reviews/" --> INC["incoming/"]
        OUT["outgoing/"] -- "server zip →<br/>client download" --> AG2["Agent CWD"]
        REG["New registration"] --> LOG["pwned.log"]
    end
```

---

## What Is NOT Logged

The framework's logging is minimal by design:

- **No request logging** — `log_request()` is overridden to a no-op, so `BaseHTTPRequestHandler` never writes HTTP access logs
- **No command history** — commands and their output print to the operator console but are never written to disk
- **No session audit trail** — `pwnedDict` is in-memory only; if the server restarts, all session state is lost (agents re-register on next poll)
- **No agent-side logging** — clients keep no persistent log of received commands

If you need command/output auditing, wrap the server session in `script`/`tee` or redirect console output: `python3 c2_server_linux.py | tee session.log`.

---

## Forensic Indicators (Defender's View)

For blue-team use, these artifacts are reliable IOCs on a compromised host:

| Indicator | Location |
|---|---|
| `Job_*.txt`, `clipboard_*.txt`, `screenshot_*.png`, `Keys.log` | Agent's working directory |
| Fernet tokens in URL query strings | Proxy/firewall logs: `GET /book?isbn=gAAA...`, `GET /author?name=gAAA...` |
| `PUT /reviews/gAAA...` with large bodies | Network logs — file exfiltration |
| `POST /inventory` with `index=gAAA...` body | Network logs — command output |
| Bookstore-themed routes to a single host | Repeated polling every `DELAY` seconds (default 3s) |
| `Apache/4.6.2 (CentOS)` server banner | Response headers — Apache 4.6.2 doesn't exist; the version string itself is anomalous |
| `index=` form field with base64 blob | POST bodies — the `RESPONSE_KEY` prefix is a static signature |

---

## Cleanup Checklist

When tearing down a lab or engagement:

- **Server**: `pwned.log`, `incoming/*`, `outgoing/*`, `__pycache__/`
- **Agent**: `Job_*.txt`, `clipboard_*.txt`, `Keys.log`, `screenshot_*.png`, `*.zip`, `__pycache__/`, the agent binary/script itself
- **Network**: proxy/firewall logs containing the bookstore routes (outside the framework's control)