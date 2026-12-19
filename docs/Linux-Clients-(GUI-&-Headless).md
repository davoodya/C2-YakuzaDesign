---
layout: default
title: "Linux Clients (GUI & Headless)"
---
Two Linux agent variants exist: `linux_client_gui.py` for desktop targets with a display, and `linux_client_headless.py` for servers and minimal installs without GUI libraries. Both share the same polling loop, identity scheme, and core command set as the Windows agent — see [Windows Client (win_client.py)](Windows-Client-%28win_client.py%29.html) for the full protocol walkthrough.

---

## Variant Comparison

| Attribute | `linux_client_gui.py` | `linux_client_headless.py` |
|---|---|---|
| **Target** | Linux desktops (X11/Wayland) | Servers, containers, minimal installs |
| **Identity token** | `LOGNAME@uname().nodename@epoch` | Same |
| **Shebang** | `#!/usr/bin/env python3` | `#!/usr/bin/env python3` |
| **Keylogging** | `client keylog on/off` via `pynput` | Not available |
| **Screenshots** | `client screenshot` via `ImageGrab` | Not available |
| **Remote typing** | `client type TEXT` via `Controller` | Not available |
| **Display image** | `client display IMAGE` | Not available |
| **Max volume** | `client max volume` / `client max` | Not available |
| **Clipboard** | `client get clipboard` via `pyperclip` | `client get clipboard` (still imported) |
| **File transfer / zip / jobs** | Full support | Full support |

The headless variant drops the `pynput`, `PIL`, and keyboard imports but still imports `pyperclip` — so `client get clipboard` exists in both, though it requires a clipboard mechanism (X11/Wayland tools like `xclip`/`xsel`) to actually return data.

---

## Shared Startup Sequence

Both files follow the same boot order:

1. Print the magenta `[+]-------------C2 Client Side-------------[+]` banner
2. Build the identity token: `getenv("LOGNAME", "Unknown-Username") + "@" + uname().nodename + "@" + str(time())`
3. Encrypt once at startup: `encryptedClient = cipher.encrypt(client.encode()).decode()` — reused on every poll
4. Initialize state: `delay = DELAY`, `jobs = []`, `jobCount = 0`, `clipCount = 0` (GUI adds `listener = None`, `keyLog = []`, `shoutCount = 0`)
5. Enter the infinite `while True` polling loop

The `if __name__ == "__main__":` guard prevents `multiprocessing.Process` (background jobs) from re-running the main code in child processes.

---

## Polling Loop

Identical to the Windows agent:

```mermaid
graph TD
    A["GET /book?isbn=enc(identity)"] --> B{"status_code?"}
    B -- "404" --> C["raise RequestException<br/>sleep(delay), retry"]
    B -- "204" --> D["server-side command ran<br/>re-poll immediately"]
    B -- "200" --> E["cipher.decrypt(response.content)<br/>dispatch command"]
    E --> F["execute → POST /inventory output<br/>POST /title cwd (cd only)"]
    F --> A
    C --> A
```

- **404** → registration ACK or inactive session; sleep `delay` and retry. `RequestException` (server unreachable) follows the same path — retries forever.
- **204** → `server ...` command ran on the operator host; re-poll without sleeping.
- **200** → decrypt the body and dispatch.
- `KeyboardInterrupt` exits with a banner; unknown exceptions print the error and exit.

All requests use `HEADERS` (Chrome User-Agent spoof) and `PROXY` from `settings.py`.

---

## Command Dispatch

Both variants share this dispatch order:

| Command | Behavior |
|---|---|
| `cd` (bare) | `chdir(path.expanduser("~"))`, POST home dir to `CWD_RESPONSE` |
| `cd PATH` | `chdir(PATH)`; `FileNotFoundError`/`NotADirectoryError`/`PermissionError`/`OSError` reported back; success POSTs `getcwd()` to `CWD_RESPONSE` |
| `COMMAND &` | Background job via `multiprocessing.Process` → `run_job()` writes output to `Job_N.txt` and POSTs the PID |
| Other non-`client` command | `subprocess.run(command, shell=True, stdout=PIPE, stderr=STDOUT)` → output POSTed to `RESPONSE` |
| `client ...` | Framework commands (below) |
| Unrecognized | POSTs "Wrong/Unknown Input" notice |

### `client` Commands — Both Variants

| Command | Implementation |
|---|---|
| `client download FILE` | GET `FILE_REQUEST` with encrypted filepath → decrypt response → write to disk |
| `client upload FILE` | Read file → `cipher.encrypt` → PUT to `FILE_SEND/<enc_filename>` → lands in server `incoming/` |
| `client zip FILE` | `AESZipFile` (LZMA + `WZ_AES`, `ZIP_PASSWORD`) → `FILE.zip`; directories rejected |
| `client unzip FILE` | Extract AES-zip with `ZIP_PASSWORD` into the file's directory |
| `client kill` | `exit()` — terminates the agent |
| `client delay SECONDS` | Change inactive-poll sleep interval; must be positive |
| `client get clipboard` | `pyperclip.paste()` → `clipboard_N.txt` |

### `client` Commands — GUI Variant Only

| Command | Implementation |
|---|---|
| `client keylog on` | `pynput.keyboard.Listener(on_press=on_press)` appends to `keyLog` |
| `client keylog off` | Stop listener, write `keyLog` to `Keys.log` (readable substitutions for enter/space/shift/backspace), clear state |
| `client type TEXT` | `pynput.keyboard.Controller().type(text)` — types on the victim's keyboard |
| `client screenshot` | `ImageGrab.grab(all_screens=True)` → `screenshot_N.png` |
| `client display IMAGE` | `Image.open(filepath).show()` — opens an image on the victim's screen |
| `client max volume` / `client max` | Press `Key.media_volume_up` 50 times via `Controller` |

Notably absent from both Linux variants (Windows-only features): `client flip screen`, `client rotate screen` (`rotatescreen`), and `client play FILE.wav` (`winsound`).

---

## Helper Functions

| Function | Variant | Role |
|---|---|---|
| `post_to_server(message, response_path=RESPONSE)` | Both | Encrypt + POST; silently returns on `RequestException` |
| `run_job(os_command, count)` | Both | `multiprocessing` target; `Popen` output → `Job_N.txt`, POSTs PID |
| `get_filename(input_string)` | Both | Extract filepath arg (tokens 2+), normalize `\` → `/` |
| `on_press(key_press)` | GUI only | `pynput` callback appending keystrokes to `keyLog` |

Note: `run_job`'s status message references Windows `tasklist`/`taskkill` commands — a cosmetic leftover; on Linux use `ps`/`kill` instead.

---

## Artifacts Written to Disk

| File | Variant | Created by |
|---|---|---|
| `Job_N.txt` | Both | Background jobs (`COMMAND &`) |
| `clipboard_N.txt` | Both | `client get clipboard` |
| `Keys.log` | GUI | `client keylog off` |
| `screenshot_N.png` | GUI | `client screenshot` |
| `*.zip` | Both | `client zip` |

All artifacts land in the agent's CWD and must be exfiltrated with `client upload`. See [Logging & Runtime Artifacts](Logging-%26-Runtime-Artifacts.html).

---

## Platform Requirements

| Feature | Requirement |
|---|---|
| Keylogging | Root or input-group membership; X11/Wayland session |
| Screenshots | `scrot`/`grim` or equivalent; `ImageGrab` needs a display |
| Clipboard | `xclip`, `xsel`, or `wl-clipboard` installed |
| Remote typing / volume keys | Active desktop session |

On a truly headless target, use `linux_client_headless.py` — the GUI variant will fail at import or runtime without a display. See [Getting Started & Deployment](Getting-Started-%26-Deployment.html) and [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html).

---

## Dependencies

Both: `requests`, `colorama`, `pyzipper`, `pyperclip`, `multiprocessing`, plus `cipher` from `encryption.py` and constants from `settings.py`. GUI adds: `pynput`, `pillow` (`ImageGrab`, `Image`). Install via `requirements.txt`.