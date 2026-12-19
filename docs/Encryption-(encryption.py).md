---
layout: default
title: "Encryption (encryption.py)"
---
`encryption.py` is the shared cryptographic module for the entire Yakuza C2 framework. It is only 16 lines long, but every encrypted payload in the system — commands, output, filenames, file contents, identity tokens — flows through the single `cipher` object it exports.

---

## File Overview

| Attribute | Value |
|---|---|
| **File** | `encryption.py` |
| **Exports** | `cipher` (Fernet instance), `pad_key()` |
| **Algorithm** | Fernet — AES-128 in CBC mode with HMAC-SHA256 authentication |
| **Key source** | `KEY` constant from `settings.py` |
| **Imported by** | `c2_server.py`, `c2_server_linux.py`, `win_client.py`, `linux_client_gui.py`, `linux_client_headless.py` |

---

## Complete Source

```python
from cryptography.fernet import Fernet
from base64 import urlsafe_b64encode
from settings import KEY


def pad_key(key):
    """this function will statisfy encryption Key requirements to having a full 32 characters"""
    # While key length is not 32 characters, add P to the end of the key until it is 32 chars
    while len(key) % 32 != 0:
        key += "P"
    return key


"""Pad out key to 32 chars, then byte encoding and urlsafe_b64 encoding do on key, 
then create a AES/CBC mode Cipher Object"""
cipher = Fernet(urlsafe_b64encode(pad_key(KEY).encode()))
```

---

## How It Works

### `pad_key(key)`

Fernet requires a 32-byte, URL-safe base64-encoded key. `pad_key()` takes the human-readable `KEY` string from `settings.py` and appends the character `P` until its length is a multiple of 32:

```python
while len(key) % 32 != 0:
    key += "P"
```

With the default `KEY = "U can't touch this!"` (19 characters), the padded result is `"U can't touch this!PPPPPPPPPPPPP"` (32 characters).

### `cipher` Object

The module-level `cipher` is instantiated once at import time:

```python
cipher = Fernet(urlsafe_b64encode(pad_key(KEY).encode()))
```

The pipeline is:

1. `pad_key(KEY)` — pad the string to 32 characters
2. `.encode()` — convert to bytes
3. `urlsafe_b64encode(...)` — base64-encode into Fernet's required key format
4. `Fernet(...)` — create the cipher object

Because `cipher` is created at **import time**, the `KEY` value is effectively frozen into every component the moment it starts. Changing `KEY` in `settings.py` requires restarting the server and redeploying/rebuilding all agents.

---

## What Gets Encrypted

| Payload | Encrypted by | Where |
|---|---|---|
| Identity token (`user@host@epoch`) | Client | `GET /book?isbn=` query value |
| Commands | Server | `200` response body to polling client |
| Command output | Client | `POST /inventory` body (`index=` field) |
| Working directory | Client | `POST /title` body |
| Requested filepath | Client | `GET /author?name=` query value |
| Downloaded file bytes | Server | `200` response body on `FILE_REQUEST` |
| Uploaded filename | Client | `PUT /reviews/<enc_name>` path segment |
| Uploaded file bytes | Client | `PUT` request body |

Fernet tokens are URL-safe base64 by design, so ciphertext survives being placed in URL query strings and path segments without additional encoding (clients still `quote`/`unquote_plus` where needed).

---

## ZIP Encryption (Separate Mechanism)

File archives use a **different** encryption layer that does not involve `cipher`:

```python
AESZipFile(filename, "w", compression=ZIP_LZMA, encryption=WZ_AES)
zip_file.setpassword(ZIP_PASSWORD)
```

- Implemented via `pyzipper`'s `AESZipFile` with `WZ_AES` (WinZip AES) encryption and LZMA compression
- Keyed by `ZIP_PASSWORD` from `settings.py` (default `b"*--->Red_Team_Winning<---*"`) — a `bytes` value, independent of `KEY`
- Used by `client zip`/`client unzip` on agents and `server zip`/`server unzip` on the operator host

So the framework has two distinct secrets: `KEY` (Fernet, all HTTP payloads) and `ZIP_PASSWORD` (AES, archive files). See [Configuration (settings.py)](Configuration-%28settings.py%29.html).

---

## Security Properties & Limitations

| Property | Detail |
|---|---|
| Confidentiality | AES-128-CBC per the Fernet spec |
| Integrity | Fernet includes HMAC-SHA256 — tampered ciphertext fails decryption with `InvalidToken` |
| Key management | **Hardcoded shared key** — `KEY` ships in source and is compiled into binaries; anyone with the repo or an extracted binary has the key |
| Key derivation | **None** — `pad_key()` is padding, not a KDF. The padded ASCII string is used directly as the Fernet key, giving low entropy for short keys |
| Transport | Plain HTTP — encryption is at the payload layer only; request timing, sizes, and metadata are observable |
| Authentication | Possession of `KEY` is the only credential — no per-agent keys, no mutual auth |

Practical implications:

- **Change `KEY` before any real deployment** — the default is public in the repo
- A longer, high-entropy `KEY` (up to 32 chars) meaningfully increases key strength since there is no KDF
- Extracting `KEY` from a compiled agent (PyInstaller binaries are trivially unpackable) compromises all traffic, past and present — Fernet provides no forward secrecy