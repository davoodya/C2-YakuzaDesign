---
layout: default
title: "Glossary"
---

Definitions of terms, variables, and code constructs used throughout the Yakuza C2 wiki. Terms are grouped by domain.

---

## C2 Concepts

| Term | Definition |
|---|---|
| **C2 (Command & Control)** | The infrastructure pattern where a central server issues commands to agents on compromised hosts. Yakuza C2 implements this over plain HTTP |
| **Agent / Client** | A script running on a compromised host that polls the server for commands. Three variants: `win_client.py`, `linux_client_gui.py`, `linux_client_headless.py` |
| **Operator** | The person running the C2 server and typing commands at the interactive prompt |
| **Session** | A registered agent in `pwnedDict`, identified by its `pwnedId`. Only one session is "active" at a time |
| **Polling / Beaconing** | The client's infinite loop of `GET /book?isbn=` requests to check for commands. Interval controlled by `DELAY` |
| **Exfiltration** | Moving data off a target — here via `client upload` (PUT to `/reviews/`) landing in `incoming/` |
| **Pwned** | Slang for "compromised." Used throughout the codebase: `pwnedDict`, `pwnedId`, `pwned.log`, "has been Pwned" banner |

---

## Server-Side Constructs

| Term | Definition |
|---|---|
| `C2Handler` | The `BaseHTTPRequestHandler` subclass in both server files that implements `do_GET`, `do_POST`, `do_PUT`, and `handle_post_data` |
| `ThreadingHTTPServer` | Python stdlib HTTP server that spawns a thread per request — allows concurrent agent polls |
| `pwnedDict` | Global `dict[int, str]` mapping `pwnedId → "account@hostname@epoch"` for all registered agents |
| `pwnedId` | Monotonic integer counter assigned to each newly registered agent |
| `activeClient` | The `pwnedId` currently receiving commands; starts at `1`, changed via `server control` |
| `cwd` | Global string holding the active client's last-reported working directory; rendered in the operator prompt |
| `get_new_client()` | Failover function called when the active client dies or is killed — resets state or prompts for a replacement session |
| `handle_post_data()` | Server method that decodes POST bodies: strip `index=` → `unquote_plus()` → `cipher.decrypt()` |
| `server_version` / `sys_version` | Overridden to `"Apache/4.6.2"` / `"(CentOS)"` so the server masquerades as Apache in response headers |
| `log_request()` | Overridden to a no-op — suppresses default HTTP request logging |

---

## Client-Side Constructs

| Term | Definition |
|---|---|
| **Identity token** | `username@hostname@epoch_time` — encrypted once at startup and sent on every poll as the `isbn` query value |
| `encryptedClient` | The Fernet-encrypted identity token, computed once and reused for the agent's lifetime |
| `jobs` / `jobCount` | List/counter tracking `multiprocessing.Process` background jobs spawned by `COMMAND &` |
| `keyLog` / `listener` | In-memory keystroke buffer and the `pynput.keyboard.Listener` instance for `client keylog` |
| `run_job()` | `multiprocessing` target that runs a backgrounded command with output to `Job_N.txt` |
| `post_to_server()` | Client helper that encrypts and POSTs a message to `RESPONSE` or `CWD_RESPONSE` |
| `get_filename()` | Parses the filepath argument from `client` commands (tokens 2+, slashes normalized) |

---

## HTTP Routes (Bookstore Camouflage)

| Constant | Route | Purpose |
|---|---|---|
| `CMD_REQUEST` | `/book?isbn=` | Client polls for commands |
| `FILE_REQUEST` | `/author?name=` | Client requests a file download |
| `FILE_SEND` | `/reviews` | Client uploads a file (PUT) |
| `RESPONSE` | `/inventory` | Client POSTs command output |
| `CWD_RESPONSE` | `/title` | Client POSTs its working directory |
| `RESPONSE_KEY` | `index` | Form field name prefixing POSTed output |

---

## Configuration Constants (`settings.py`)

| Term | Definition |
|---|---|
| `PORT` | TCP port for C2 traffic (default `12921`) |
| `BIND_ADDR` | Server bind interface; `""` = all interfaces |
| `C2_SERVER` | Server address clients connect to — must be set before deployment |
| `KEY` | Source string for the Fernet key (≤32 chars, padded by `pad_key()`) |
| `ZIP_PASSWORD` | `bytes` password for AES-encrypted zip archives |
| `DELAY` | Seconds between polls for inactive/unreachable clients |
| `INPUT_TIMEOUT` | Operator prompt timeout; enables cloud keep-alive when set (e.g. `225`) |
| `KEEP_ALIVE_CMD` | Command auto-sent on prompt timeout (default `"whoami"`) |
| `INCOMING` / `OUTGOING` | Server staging directories for uploads/downloads |
| `HEADERS` | Client HTTP headers; spoofs a Chrome User-Agent |
| `PROXY` | Optional proxy dict for client requests (e.g. Tor) |
| `LOG` | Path of `pwned.log` |
| `SHELL` / `SHELL_LINUX` / `SHELL_WINDOWS` | Shells spawned by `server shell` per detected OS |

---

## Cryptography Terms

| Term | Definition |
|---|---|
| `cipher` | The shared `Fernet` instance exported by `encryption.py`; encrypts every HTTP payload 
| **Fernet** | Symmetric encryption scheme from the `cryptography` library — AES-128-CBC + HMAC-SHA256, URL-safe base64 tokens |
| `pad_key()` | Function that pads `KEY` with `P` characters to a 32-char multiple before base64 encoding |
| `AESZipFile` / `WZ_AES` | `pyzipper` classes providing WinZip-AES-encrypted archives for `client zip`/`server zip` |
| `InvalidToken` | Exception raised when Fernet decryption fails — typically a `KEY` mismatch between server and client |

---

## Status-Code Semantics

| Code | Meaning in this protocol |
|---|---|
| `200` | Response body carries an encrypted payload (command, file, or POST/PUT ACK) |
| `204` | A `server ...` command ran locally; nothing for the client |
| `404` | Registration ACK (new client) or "no command" (inactive client) |

---

## External Tools & Libraries

| Term | Definition |
|---|---|
| **PyInstaller** | Bundles Python scripts into standalone executables; used for all `BuildVersions/` binaries |
| **UPX** | Executable compressor; shrinks binaries but raises AV detection rates |
| `pynput` | Keyboard monitoring/control library — powers keylogging, `client type`, `client max volume` |
| `pyperclip` | Cross-platform clipboard access for `client get clipboard` |
| `ImageGrab` (Pillow) | Screenshot capture for `client screenshot` |
| `rotatescreen` | Windows display rotation for `client flip`/`client rotate` |
| `winsound` | Windows stdlib audio playback for `client play` |
| `inputimeout` | `input()` with a timeout — drives the cloud keep-alive mechanism |
| `colorama` | Cross-platform colored terminal output |
| `dos2unix` | Line-ending converter used by `miscs/cp_files.sh` on shebang'd scripts |

---

## Abbreviations

| Abbrev. | Meaning |
|---|---|
| C2 | Command & Control |
| CWD | Current Working Directory |
| ELF | Executable and Linkable Format (Linux binaries) |
| IOC | Indicator of Compromise |
| NAT | Network Address Translation |
| ACK | Acknowledgment |
| AV | Antivirus |
| VPS | Virtual Private Server |