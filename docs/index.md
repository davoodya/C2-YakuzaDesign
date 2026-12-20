---
layout: default
title: "Wiki Pages"
---

Browse the documentation by topic.

- [Home](Home.html) — project introduction and overview.

### 1. Overview
- [Getting Started & Deployment](Getting-Started-%26-Deployment.html)
- [Architecture & Communication Protocol](Architecture-%26-Communication-Protocol.html)

### 2. C2 Server
- [Windows Server (c2_server.py)](Windows-Server-%28c2_server.py%29.html)
- [Linux Server (c2_server_linux.py)](Linux-Server-%28c2_server_linux.py%29.html)
- [Operator Console & Session Management](Operator-Console-%26-Session-Management.html)

### 3. Clients
- [Windows Client (win_client.py)](Windows-Client-%28win_client.py%29.html)
- [Linux Clients (GUI & Headless)](Linux-Clients-%28GUI-%26-Headless%29.html)
- [Client Commands & Capabilities](Client-Commands-%26-Capabilities.html)

### 4. Shared Infrastructure
- [Configuration (settings.py)](Configuration-%28settings.py%29.html)
- [Encryption (encryption.py)](Encryption-%28encryption.py%29.html)
- [Logging & Runtime Artifacts](Logging-%26-Runtime-Artifacts.html)

### 5. Build & Tooling
- [Compiled Binaries (BuildVersions)](Compiled-Binaries-%28BuildVersions%29.html)
- [Helper Scripts (miscs)](Helper-Scripts-%28miscs%29.html)

### 6. Reference
- [Glossary](Glossary.html)

---

{% assign project = site.data.project %}

### Project resources

{% if project.website %}[Official website]({{ project.website }}) · {% endif %}{% if project.project_page %}[Project overview]({{ project.project_page }}) · {% endif %}{% if project.repository_url %}[Source repository]({{ project.repository_url }}){% endif %}
