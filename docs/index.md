---
layout: default
title: "Home"
---

**Yakuza C2** is an HTTP-based Command & Control (C2) framework written in Python 3.8+ for red team operations, penetration testing, and security research. It implements a client-server architecture where a central server dispatches encrypted commands to agents (clients) running on compromised Windows and Linux hosts. All traffic is encrypted with Fernet (AES-256 CBC) and disguised behind HTTP endpoints that mimic a bookstore web application.

## Wiki Pages  
  
### 1. Overview  
- [Getting Started & Deployment](Getting-Started-%26-Deployment.md)  
- [Architecture & Communication Protocol](Architecture-%26-Communication-Protocol.md)  
  
### 2. C2 Server  
- [Windows Server (c2_server.py)](Windows-Server-%28c2_server.py%29.md)  
- [Linux Server (c2_server_linux.py)](Linux-Server-%28c2_server_linux.py%29.md)  
- [Operator Console & Session Management](Operator-Console-%26-Session-Management.md)  
  
### 3. Clients  
- [Windows Client (win_client.py)](Windows-Client-%28win_client.py%29.md)  
- [Linux Clients (GUI & Headless)](Linux-Clients-%28GUI-%26-Headless%29.md)  
- [Client Commands & Capabilities](Client-Commands-%26-Capabilities.md)  
  
### 4. Shared Infrastructure  
- [Configuration (settings.py)](Configuration-%28settings.py%29.md)  
- [Encryption (encryption.py)](Encryption-%28encryption.py%29.md)  
- [Logging & Runtime Artifacts](Logging-%26-Runtime-Artifacts.md)  
  
### 5. Build & Tooling  
- [Compiled Binaries (BuildVersions)](Compiled-Binaries-%28BuildVersions%29.md)  
- [Helper Scripts (miscs)](Helper-Scripts-%28miscs%29.md)  
  
### 6. Reference  
- [Glossary](Glossary.md)  

---


## Project at a Glance

| Attribute | Value |
|---|---|
| **Language** | Python 3.8+ |
| **Platforms** | Windows 10+, Linux (Ubuntu 20.04+, Debian, Arch) |
| **Encryption** | Fernet / AES-256 CBC via `cryptography` library |
| **Transport** | HTTP with obfuscated bookstore-themed endpoints |
| **Session Mgmt** | Multi-client via `pwnedDict` global dictionary |
| **Server** | `ThreadingHTTPServer` with `C2Handler` request handler |
| **Author** | Davood Yahay (D.Yakuza) |
| **License** | MIT |

---

## Repository Structure

```
C2-YakuzaDesign/
├── c2_server.py               # Windows C2 server
├── c2_server_linux.py         # Linux C2 server
├── win_client.py              # Windows agent (full-featured)
├── linux_client_gui.py        # Linux agent with GUI capabilities
├── linux_client_headless.py   # Lightweight Linux agent (no GUI)
├── encryption.py              # Fernet cipher module (shared)
├── settings.py                # Centralized configuration (shared)
├── requirements.txt           # Linux dependencies
├── requirements-win.txt       # Windows dependencies (adds pynput, pyperclip, pywin32)
├── win_client.spec            # PyInstaller build spec
├── miscs/                     # Helper scripts (cp_files.sh, start6.sh, sync_files.py)
├── BuildVersions/             # Prebuilt binaries (Version 1.0.0)
│   ├── Linux/                 # Server & client ELF binaries (with/without UPX)
│   └── Windows/               # win_client .exe variants
└── incoming/ / outgoing/      # Runtime staging directories (auto-created)
```

---

## High-Level Topology

```mermaid
graph TB
    subgraph Server["C2 Server"]
        SRV_WIN["c2_server.py<br/>(Windows)"]
        SRV_LIN["c2_server_linux.py<br/>(Linux)"]
        HANDLER["C2Handler<br/>(BaseHTTPRequestHandler)"]
        HTTPD["ThreadingHTTPServer<br/>(BIND_ADDR:PORT)"]
        STATE["Global State:<br/>pwnedDict, activeClient,<br/>pwnedId, cwd"]
        DIRS["incoming/ &amp; outgoing/<br/>staging directories"]
        LOGF["pwned.log"]
    end

    subgraph Clients["Agents on Compromised Hosts"]
        WIN["win_client.py<br/>(Windows full-featured)"]
        GUI["linux_client_gui.py<br/>(Linux GUI)"]
        HL["linux_client_headless.py<br/>(Linux headless)"]
    end

    subgraph Shared["Shared Modules"]
        ENC["encryption.py<br/>(cipher object)"]
        CFG["settings.py<br/>(PORT, KEY, routes)"]
    end

    SRV_WIN --- HANDLER
    SRV_LIN --- HANDLER
    HANDLER --- HTTPD
    HANDLER --- STATE
    HANDLER --- DIRS
    HANDLER --- LOGF

    WIN -- "HTTP GET/POST/PUT<br/>(Fernet-encrypted)" --> HTTPD
    GUI -- "HTTP GET/POST/PUT<br/>(Fernet-encrypted)" --> HTTPD
    HL -- "HTTP GET/POST/PUT<br/>(Fernet-encrypted)" --> HTTPD

    ENC -. "imported by" .-> SRV_WIN
    ENC -. "imported by" .-> SRV_LIN
    ENC -. "imported by" .-> WIN
    ENC -. "imported by" .-> GUI
    ENC -. "imported by" .-> HL
    CFG -. "imported by" .-> ENC
    CFG -. "imported by" .-> SRV_WIN
    CFG -. "imported by" .-> WIN
```

---

## Communication Model

Clients poll the server in an infinite loop. Each client constructs a unique identity token of the form `username@hostname@epoch_time`, encrypts it with the shared `cipher` object, and appends it to the `CMD_REQUEST` route (`/book?isbn=`) in an HTTP GET request. The server decrypts the token, registers the client in `pwnedDict`, and responds with an encrypted command (HTTP 200) or a 404/204 status to indicate "no command" or "server-side command executed."

File transfers use dedicated routes: `FILE_REQUEST` (`/author?name=`) for downloads (GET) and `FILE_SEND` (`/reviews`) for uploads (PUT). Command output is POSTed back to `RESPONSE` (`/inventory`), and the client's working directory is sent to `CWD_RESPONSE` (`/title`).

For details, see [Architecture & Communication Protocol](Architecture-%26-Communication-Protocol.md).

```mermaid
sequenceDiagram
    participant Client as "Client (win_client.py)"
    participant Server as "C2Handler (do_GET)"

    Note over Client: Build identity - username@hostname@epoch
    Client->>Server: GET /book?isbn={encrypted_identity}
    alt New client (not in pwnedDict)
        Server-->>Client: HTTP 404 (registration ACK)
        Note over Server: pwnedId incremented, pwnedDict stores identity
        Note over Server: Log to pwned.log
    else Known client, is activeClient
        Note over Server: Operator types command at prompt
        Server-->>Client: HTTP 200 + cipher.encrypt(command)
    else Known client, not activeClient
        Server-->>Client: HTTP 404 (sleep and retry)
    end

    Note over Client: Decrypt command, execute

    Client->>Server: POST /inventory {index=cipher.encrypt(output)}
    Note over Server: C2Handler.do_POST calls handle_post_data then prints result
    Server-->>Client: HTTP 200

    Note over Client,Server: File transfer uses GET /author?name= and PUT /reviews/
```

---

## Encryption Layer

All payloads — commands, command output, file contents, and filenames — are encrypted with a single `cipher` object instantiated in `encryption.py`. The `cipher` is a `cryptography.fernet.Fernet` instance keyed by the `KEY` constant from `settings.py` (default `"U can't touch this!"`). The `pad_key()` function pads the key to exactly 32 characters before base64-encoding it.

ZIP archives use AES encryption (via `pyzipper`) with a separate `ZIP_PASSWORD` constant (`b"*--->Red_Team_Winning<---*"`).

For details, see [Encryption (encryption.py)](Encryption-%28encryption.py%29.md).

| Mechanism | Implementation | Key Source |
|---|---|---|
| HTTP payload encryption | `Fernet(urlsafe_b64encode(pad_key(KEY).encode()))` in `encryption.py` | `KEY` in `settings.py` |
| ZIP archive encryption | `AESZipFile(..., encryption=WZ_AES)` with `ZIP_PASSWORD` | `ZIP_PASSWORD` in `settings.py` |

---

## Server Variants

Two server scripts exist — `c2_server.py` for Windows and `c2_server_linux.py` for Linux — both sharing the same `C2Handler` class structure. The handler subclasses `BaseHTTPRequestHandler` and masquerades as `Apache/4.6.2 (CentOS)` via overridden `server_version` and `sys_version` attributes. The server is instantiated as a `ThreadingHTTPServer` bound to `(BIND_ADDR, PORT)` and runs via `server.serve_forever()`.

Global state variables `pwnedDict`, `activeClient`, `pwnedId`, and `cwd` track connected sessions and the operator's current working context. The operator interacts through an interactive prompt that appears when the active client polls for a command.

For details, see [Windows Server (c2_server.py)](Windows-Server-%28c2_server.py%29.md) and [Linux Server (c2_server_linux.py)](Linux-Server-%28c2_server_linux.py%29.md).

---

## Client Variants

Three client implementations target different platforms and environments:

| Client | File | Platform | Key Capabilities |
|---|---|---|---|
| Windows | `win_client.py` | Windows | Keylogging (`pynput`), screenshots (`ImageGrab`), clipboard (`pyperclip`), screen rotation (`rotatescreen`), audio playback (`winsound`), background jobs |
| Linux GUI | `linux_client_gui.py` | Linux w/ display | Keylogging, screenshots, clipboard, remote typing — requires GUI libraries |
| Linux Headless | `linux_client_headless.py` | Linux (server/minimal) | File ops, command execution, background jobs — no GUI dependencies |

All clients share the same polling loop pattern: construct an encrypted identity token, issue `GET` requests to `CMD_REQUEST`, decrypt the response, execute the command, and `POST` results back to `RESPONSE`. The Windows client builds its identity from `USERNAME` and `COMPUTERNAME` environment variables, while Linux clients use `LOGNAME` and `uname().nodename`.

For details, see [Windows Client (win_client.py)](Windows-Client-%28win_client.py%29.md) and [Linux Clients (GUI & Headless)](Linux-Clients-%28GUI-%26-Headless%29.md).

---

## Obfuscated HTTP Endpoints

All HTTP routes are defined in `settings.py` and themed as a bookstore API to blend with legitimate web traffic:

| Constant | Route | HTTP Method | Purpose |
|---|---|---|---|
| `CMD_REQUEST` | `/book?isbn=` | GET | Client polls for commands |
| `FILE_REQUEST` | `/author?name=` | GET | Client requests file download |
| `FILE_SEND` | `/reviews` | PUT | Client uploads file to server |
| `RESPONSE` | `/inventory` | POST | Client sends command output |
| `CWD_RESPONSE` | `/title` | POST | Client sends current working directory |

---

## Module Dependency Map

```mermaid
graph LR
    CFG["settings.py"]
    ENC["encryption.py"]
    SRV["c2_server.py"]
    SRVL["c2_server_linux.py"]
    WINC["win_client.py"]
    GUIC["linux_client_gui.py"]
    HLC["linux_client_headless.py"]

    ENC -- "from settings import KEY" --> CFG
    SRV -- "from encryption import cipher" --> ENC
    SRV -- "from settings import CMD_REQUEST, ..." --> CFG
    SRVL -- "from encryption import cipher" --> ENC
    SRVL -- "from settings import CMD_REQUEST, ..." --> CFG
    WINC -- "from encryption import cipher" --> ENC
    WINC -- "from settings import CMD_REQUEST, ..." --> CFG
    GUIC -- "from encryption import cipher" --> ENC
    GUIC -- "from settings import CMD_REQUEST, ..." --> CFG
    HLC -- "from encryption import cipher" --> ENC
    HLC -- "from settings import CMD_REQUEST, ..." --> CFG
```

---

## Key Dependencies

The project uses two dependency manifests: `requirements.txt` (Linux) and `requirements-win.txt` (Windows). The Windows file adds `pynput`, `pyperclip`, and `pywin32` for GUI agent capabilities.

| Package | Purpose |
|---|---|
| `cryptography` | Fernet (AES-256 CBC) encryption for all payloads |
| `requests` | HTTP client library used by all agents |
| `pyzipper` | AES-encrypted ZIP archive creation/extraction |
| `colorama` | Colored terminal output on server and clients |
| `inputimeout` | Timed input on server to handle cloud hosting keep-alive |
| `pillow` | Screenshot capture (`ImageGrab`) on GUI clients |
| `pynput` | Keylogging and keyboard simulation (Windows / Linux GUI) |
| `pyperclip` | Clipboard access |
| `rotate-screen` | Display rotation (Windows only) |

For details, see [Getting Started & Deployment](Getting-Started-%26-Deployment.md).

---