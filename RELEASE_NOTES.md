## Yakuza C2 — Version 2.0.1
Prebuilt Windows agents for the Yakuza C2 framework.  
  
### ⚠️ Important: Configure Before Use  
  
These binaries are compiled with `C2_SERVER = "localhost"` — they only connect to a server on the **same machine**.  
  
To point the agent at your own C2 server:  
  
1. Edit `settings.py` and set your server IP: 
 
```python  
C2_SERVER = "YOUR.SERVER.IP.HERE"  
```

Rebuild the executable manually with PyInstaller:

```python  
pip install pyinstaller  
pyinstaller --onefile --noconsole --name win_client win_client.py
```
Deploy the new exe from dist/win_client.exe

- Note: See the Getting Started & Deployment wiki page for full build instructions.
