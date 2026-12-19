---
layout: default
title: "Architecture & Communication Protocol"
---
This page describes how the Yakuza C2 framework is structured internally and how the server and agents communicate over HTTP — including the polling model, endpoint layout, status-code semantics, and file-transfer flows.

---

## Architectural Overview

Yakuza C2 uses a **centralized client-server (star) topology**. A single `ThreadingHTTPServer` instance on the operator machine accepts connections from any number of agents. There is no peer-to-peer communication and no persistent connection — every interaction is a discrete HTTP request/response cycle initiated by the client.

```mermaid
graph TB
    subgraph Operator["Operator Host"]
        HTTPD["ThreadingHTTPServer<br/>BIND_ADDR:PORT"]
        HANDLER["C2Handler<br/>BaseHTTPRequestHandler"]
        STATE["Global State<br/>pwnedDict / activeClient<br/>pwnedId / cwd"]
        PROMPT["Operator Prompt<br/>input / inputimeout"]
        FS["incoming/ outgoing/<br/>pwned.log"]
    end

    subgraph Agents["Compromised Hosts"]
        C1["win_client.py"]
        C2["linux_client_gui.py"]
        C3["linux_client_headless.py"]
    end

    HTTPD --> HANDLER
    HANDLER --> STATE
    HANDLER --> PROMPT
    HANDLER --> FS

    C1 -- "GET /book?isbn=<br/>POST /inventory<br/>PUT /reviews/" --> HTTPD
    C2 -- "GET /book?isbn=<br/>POST /inventory<br/>PUT /reviews/" --> HTTPD
    C3 -- "GET /book?isbn=<br/>POST /inventory<br/>PUT /reviews/" --> HTTPD
```

Key design properties:

- **Client-initiated only** — the server never opens connections to agents. Agents poll; the server answers. This traverses NAT and most egress firewalls.
- **Threaded handling** — `ThreadingHTTPServer` spawns a thread per request, so multiple agents can poll concurrently.
- **Shared-key encryption** — every payload crossing the wire is Fernet-encrypted with the `cipher` object from `encryption.py`. See [Encryption (encryption.py)](Encryption-%28encryption.py%29.html).
- **Traffic camouflage** — endpoints mimic a bookstore API (`/book`, `/author`, `/reviews`, `/inventory`, `/title`) and the server identifies itself as `Apache/4.6.2 (CentOS)` via the overridden `server_version` / `sys_version` attributes on `C2Handler`.

---

## HTTP Endpoint Map

All routes are constants in `settings.py`. Query values and bodies are always Fernet-encrypted.

| Constant | Route | Method | Direction | Purpose |
|---|---|---|---|---|
| `CMD_REQUEST` | `/book?isbn=` | GET | client → server | Poll for a command; query value is the encrypted identity token |
| `FILE_REQUEST` | `/author?name=` | GET | client → server | Request a file download; query value is the encrypted filepath |
| `FILE_SEND` | `/reviews` | PUT | client → server | Upload a file; filename is encrypted in the path (`/reviews/<enc_name>`), body is the encrypted file |
| `RESPONSE` | `/inventory` | POST | client → server | Send command output back; body is `index=<urlencoded_encrypted_output>` |
| `CWD_RESPONSE` | `/title` | POST | client → server | Report the client's current working directory |

Any request to an unrecognized path is not answered with a normal response — the server prints a warning banner identifying the source IP instead. This is a deliberate anti-probing measure in `do_GET`, `do_POST`, and `do_PUT`.

---

## Client Identity & Registration

Each agent builds a unique identity token:

```
username@hostname@epoch_time
```

- Windows: `USERNAME` + `COMPUTERNAME` environment variables
- Linux: `LOGNAME` + `uname().nodename`
- The epoch timestamp makes the token unique per agent instance

The token is Fernet-encrypted and appended to `CMD_REQUEST` as the `isbn` query value on every poll. On the server side, `C2Handler.do_GET` decrypts it, splits out `clientAccount` and `clientHostname`, and checks membership in `pwnedDict`:

- **Unknown token** → server replies `404`, increments `pwnedId`, stores `pwnedDict[pwnedId] = token`, prints a "has been Pwned" banner, and appends a line to `pwned.log`
- **Known token, is `activeClient`** → server blocks on the operator prompt, then replies `200` with the encrypted command (or `204` after a `server ...` command that needs no client action)
- **Known token, not active** → server replies `404`; the client sleeps `DELAY` seconds and polls again

---

## Status-Code Semantics

The protocol overloads HTTP status codes as a control channel:

| Code | Meaning |
|---|---|
| `200` | Response body carries an encrypted payload (command, file contents, or ACK for POST/PUT) |
| `204` | A `server ...` command was executed locally; nothing for the client to do — cleanly closes the cycle |
| `404` | Either "registration acknowledged" (new client) or "no command for you" (inactive client) |

---

## Command Execution Flow

```mermaid
sequenceDiagram
    participant Op as "Operator"
    participant Srv as "C2Handler (do_GET)"
    participant Cli as "Agent"

    loop "Every DELAY seconds"
        Cli->>Srv: "GET /book?isbn=enc(identity)"
        alt "New client"
            Srv-->>Cli: "404 - registered, logged to pwned.log"
        else "Active client"
            Op->>Srv: "types command at prompt"
            Srv-->>Cli: "200 + enc(command)"
            Cli->>Cli: "decrypt, execute locally"
            Cli->>Srv: "POST /inventory  index=enc(stdout)"
            Srv-->>Cli: "200"
            Cli->>Srv: "POST /title  index=enc(cwd)"
            Srv-->>Cli: "200"
        else "Inactive client"
            Srv-->>Cli: "404 - sleep and retry"
        end
    end
```

Notes on the flow:

- The operator prompt only appears **while the active client is polling** — the `input()` (or `inputimeout()` when `INPUT_TIMEOUT` is set) call happens inside `do_GET`, so the HTTP request stays open until a command is typed or the timeout fires `KEEP_ALIVE_CMD`.
- Commands prefixed with `server ` are handled entirely on the server (session switching, local zip/unzip, local shell, shutdown) and answered with `204`.
- Commands prefixed with `client ` and bare OS commands are encrypted and returned with `200` for the agent to execute.
- After execution, the agent POSTs stdout to `RESPONSE` and its new working directory to `CWD_RESPONSE`, keeping the server-side `cwd` prompt variable in sync.

---

## File Transfer Flows

### Download (server → client)

Triggered by `client download FILENAME`:

```mermaid
sequenceDiagram
    participant Cli as "Agent"
    participant Srv as "C2Handler"

    Cli->>Srv: "GET /author?name=enc(filepath)"
    alt "File exists on server"
        Srv-->>Cli: "200 + enc(file bytes)"
        Cli->>Cli: "decrypt, write to disk"
    else "Not found"
        Srv-->>Cli: "404"
    end
```

The agent issues a second GET to `FILE_REQUEST` with the encrypted path; `do_GET` reads the file, encrypts it, and streams it back in the response body.

### Upload (client → server)

Triggered by `client upload FILENAME`:

```mermaid
sequenceDiagram
    participant Cli as "Agent"
    participant Srv as "C2Handler"

    Cli->>Srv: "PUT /reviews/enc(filename)"
    Note over Cli: "Body = enc(file bytes)<br/>Content-Length set"
    Srv->>Srv: "decrypt filename, read Content-Length<br/>decrypt body, write to incoming/"
    Srv-->>Cli: "200"
```

`do_PUT` decrypts the filename from the URL path, reads exactly `Content-Length` bytes from the request stream, decrypts them, and writes the result into `incoming/`.

---

## POST Body Encoding

POSTed data is not raw ciphertext. `handle_post_data()` on the server reverses three layers:

1. Strip the form variable prefix `index=` (`RESPONSE_KEY`)
2. `unquote_plus()` — URL-decode (`+` → space)
3. `cipher.decrypt()` → UTF-8 decode

So the wire format is: `index=<urlencoded fernet token>` — indistinguishable from an ordinary HTML form post at a glance.

---

## Server-Side State

Four module-level globals in `c2_server.py` / `c2_server_linux.py` hold all session state:

| Variable | Type | Role |
|---|---|---|
| `pwnedDict` | `dict[int, str]` | All registered agents: `pwnedId → identity token` |
| `activeClient` | `int` | `pwnedId` currently receiving commands |
| `pwnedId` | `int` | Monotonic counter for new registrations |
| `cwd` | `str` | Last reported working directory of the active client (shown in the prompt) |

When the active client dies or is killed (`client kill`), `get_new_client()` either resets state (if no sessions remain) or presents the operator a session list to pick a new `activeClient`. See [Operator Console & Session Management](Operator-Console-%26-Session-Management.html).

---

## Evasion & Camouflage Details

| Technique | Implementation |
|---|---|
| Fake server banner | `server_version = "Apache/4.6.2"`, `sys_version = "(CentOS)"` on `C2Handler` |
| Browser User-Agent | `HEADERS` in `settings.py` spoofs Chrome 129 on Windows 10 |
| Bookstore-themed routes | `/book?isbn=`, `/author?name=`, `/reviews`, `/inventory`, `/title` |
| Suppressed request logs | `log_request()` is overridden to a no-op so `BaseHTTPRequestHandler` doesn't print requests |
| Encrypted everything | Commands, output, filenames, file bytes — all Fernet tokens |
| Optional proxying | `PROXY` in `settings.py` routes client traffic through e.g. Tor |

---

## Limitations

- **No authentication** beyond possession of the shared `KEY` — anyone with the key can register as an agent or, in principle, issue commands.
- **Single active session** — only `activeClient` receives commands; others get `404` until selected via `server control PWNED_ID`.
- **Blocking prompt** — the operator prompt lives inside `do_GET`; a slow operator delays that client's HTTP response (mitigated by `INPUT_TIMEOUT`/`KEEP_ALIVE_CMD` on cloud hosts).
- **Plain HTTP transport** — encryption is at the payload layer, not TLS; traffic analysis can still observe request timing and sizes.