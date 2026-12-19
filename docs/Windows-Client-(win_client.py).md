---
layout: default
title: "Windows Client (win_client.py)"
---
`win_client.py` is the full-featured Windows agent for the Yakuza C2 framework. It polls the C2 server over HTTP, executes operator commands, and supports advanced capabilities like keylogging, screenshots, clipboard theft, screen manipulation, audio playback, and background jobs.

---

## File Overview

| Attribute | Value |
|---|---|
| **File** | `win_client.py` |
| **Platform** | Windows 10+ |
| **Entry point** | `python win_client.py` or compiled `.exe` |
| **Identity token** | `USERNAME@COMPUTERNAME@epoch_time` |
| **Author** | Davood Yahay (D.Yakuza) |

---

## Startup Sequence

1. Prints a magenta `[+]-------------C2 Client Side-------------[+]` banner
2. Builds the identity token from `USERNAME` and `COMPUTERNAME` environment variables plus `time()` — format: `username@hostname@epoch`
3. Encrypts the token once at startup: `encryptedClient = cipher.encrypt(client.encode()).decode()` — the same ciphertext is reused on every poll
4. Initializes state: `delay = DELAY`, `jobs = []`, `jobCount = 0`, `clipCount = 0`, `shoutCount = 0`, `listener = None`, `keyLog = []`
5. Enters the infinite polling loop

The `if __name__ == "__main__":` guard plus `freeze_support()` is required so `multiprocessing.Process` (used by background jobs) works correctly in PyInstaller builds.

---

## Polling Loop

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

- **404** → treated as "no command" (new registration ACK or inactive session); the client sleeps `delay` seconds and retries. `RequestException` (server down) follows the same path — the client retries forever.
- **204** → a `server ...` command ran on the operator host; re-poll immediately without sleeping.
- **200** → body is a Fernet-encrypted command; decrypt and dispatch.
- `KeyboardInterrupt` anywhere exits cleanly with a banner; unknown exceptions print the error and exit.

All requests use `HEADERS` (Chrome User-Agent spoof) and `PROXY` from `settings.py`.

---

## Command Dispatch

The decrypted command is matched in this order:

| Command | Behavior |
|---|---|
| `cd` (bare) | `chdir` to `~` (home), POST new cwd to `CWD_RESPONSE` |
| `cd PATH` | `chdir(PATH)`; errors (`FileNotFoundError`, `NotADirectoryError`, `PermissionError`, `OSError`) are reported back; success POSTs `getcwd()` to `CWD_RESPONSE` |
| `COMMAND &` (trailing ampersand) | Background job — see below |
| Any other non-`client` command | `subprocess.run(command, shell=True, stdout=PIPE, stderr=STDOUT)` — output POSTed to `RESPONSE` |
| `client ...` | Framework commands — see table below |
| Unrecognized | POSTs "Wrong/Unknown Input" notice |

### `client` Commands

| Command | Implementation |
|---|---|
| `client download FILE` | GET `FILE_REQUEST` with encrypted filepath → decrypts response → writes file to client disk |
| `client upload FILE` | Reads file → `cipher.encrypt` → PUT to `FILE_SEND/<enc_filename>` → lands in server `incoming/` |
| `client zip FILE` | `AESZipFile` (LZMA + `WZ_AES`, `ZIP_PASSWORD`) → `FILE.zip`; files only, directories rejected |
| `client unzip FILE` | Extracts AES-zip with `ZIP_PASSWORD` into the file's directory |
| `client kill` | `exit()` — terminates the agent; server runs `get_new_client()` |
| `client delay SECONDS` | Changes the inactive-poll sleep interval; must be a positive number |
| `client get clipboard` | `pyperclip.paste()` → `clipboard_N.txt`; reports `PyperclipWindowsException` if the machine is locked |
| `client keylog on` | Starts `pynput.keyboard.Listener(on_press=on_press)` appending to `keyLog` |
| `client keylog off` | Stops listener, writes `keyLog` to `Keys.log` (with readable substitutions for enter/space/shift/backspace), clears state |
| `client type TEXT` | `pynput.keyboard.Controller().type(text)` — types text on the victim's keyboard |
| `client screenshot` | `ImageGrab.grab(all_screens=True)` → `screenshot_N.png` |
| `client display IMAGE` | `Image.open(filepath).show()` — opens an image on the victim's screen |
| `client flip screen` / `client flip` | `rotatescreen` — flips every display 180°; run again to restore |
| `client rotate screen` / `client rotate` | Rotates each display through 90° steps (4 × 1.5s) back to start |
| `client max volume` / `client max` | Presses `Key.media_volume_up` 50 times via `Controller` |
| `client play FILE.wav` | `winsound.PlaySound(filepath, SND_ASYNC)` — `.wav` files only |

`get_filename()` parses the argument after `client <verb>` (everything from token index 2 onward, joined with spaces) and normalizes `\` to `/`.

---

## Background Jobs

Appending ` &` to any OS command runs it in the background:

```python
jobs.append(Process(target=run_job, args=(command, jobCount+1)))
jobs[jobCount].start()
```

`run_job()` spawns `Popen(command, shell=True)` with stdout/stderr redirected to `Job_N.txt` on the client, then POSTs a status message with the PID — the operator can manage it with `tasklist` / `taskkill /PID`. A 1-second sleep after `start()` gives the job time to report before the next poll.

---

## Helper Functions

| Function | Role |
|---|---|
| `post_to_server(message, response_path=RESPONSE)` | Encrypts and POSTs a message; defaults to `/inventory`, also used for `/title` cwd reports. Silently returns on `RequestException` |
| `run_job(os_command, count)` | `multiprocessing` target for background jobs; writes output to `Job_N.txt` |
| `get_filename(input_string)` | Extracts the filepath argument from `client` commands; normalizes slashes; POSTs a usage error if empty |
| `on_press(key_press)` | `pynput` callback appending keystrokes to `keyLog` |

---

## Artifacts Written to Disk

| File | Created by |
|---|---|
| `Job_N.txt` | Background jobs (`COMMAND &`) |
| `clipboard_N.txt` | `client get clipboard` |
| `Keys.log` | `client keylog off` |
| `screenshot_N.png` | `client screenshot` |
| `*.zip` | `client zip` |

All artifacts land in the agent's current working directory and must be exfiltrated with `client upload`. See [Logging & Runtime Artifacts](Logging-%26-Runtime-Artifacts.html).

---

## Dependencies

Project: `cipher` from `encryption.py`; constants from `settings.py`. Third-party: `requests`, `colorama`, `pyzipper`, `pyperclip`, `pynput`, `pillow` (`ImageGrab`), `rotate-screen`, `winsound` (stdlib, Windows-only), `multiprocessing`. Install via `requirements-win.txt`. See [Getting Started & Deployment](Getting-Started-%26-Deployment.html) and [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html).