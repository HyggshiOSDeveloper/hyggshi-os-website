---
title: "NexCode IDE v4.3.1: Linux Packaging & chrome-sandbox Hotfix"
date: 2026-12-29
category: "Update-Fix"
excerpt: "NexCode IDE 4.3.1 fixes missing runtime dependency fflate in packaged builds and configures chrome-sandbox SUID permissions cleanly on Ubuntu 24.04+ and other Linux distributions."
cover: "/Resources/posts/28-12-2026/nexcode-4-3-0.png"
---

NexCode IDE **v4.3.1** is a focused hotfix release resolving startup crashes found in the packaged Linux builds (`.deb` and `.rpm`) of v4.3.0.

## What Was Fixed

### 1. Missing `fflate` Runtime Dependency
Running `nexcode-ide` after installing the v4.3.0 `.deb` package failed with:

```text
Error: Cannot find module 'fflate'
```

Because `fflate` was listed under `devDependencies`, `electron-builder` excluded it from `app.asar` even though the Node.js Extension Host (`extensionHostManager.ts`) imports it at runtime.

- **Fix:** Moved `fflate` (`^0.8.3`) to `dependencies` in `package.json`.

### 2. Linux `chrome-sandbox` SUID Permissions
On systems like **Ubuntu 24.04+**, AppArmor restricts unprivileged user namespaces, while `dpkg` runs `postinst` as `root`. As a result, `electron-builder`'s default template set `chrome-sandbox` to `0755` instead of `4755`, causing Chromium to abort on launch.

- **Fix:** Added a custom post-install script (`scripts/linux-after-install.sh`) wired to `deb.afterInstall` (and `rpm.afterInstall` in `electron-builder.yml`) that configures `/opt/NexCode IDE/chrome-sandbox` with `chown root:root` and `chmod 4755`.

### 3. `electron-builder` FpmTarget Macro Compatibility
Updated `scripts/linux-after-install.sh` to use `electron-builder`'s built-in `${sanitizedProductName}` and `${executable}` macros and plain `$APP_DIR` / `$EXECUTABLE` shell variables, preventing `FpmTarget` macro parsing errors when building `.deb` packages across `x64`, `arm64`, and `armv7l`.

## How to Update

Download the new packages from the [GitHub Releases page](https://github.com/Hyggshi-OS-project-center/NexCode/releases/tag/v4.3.1), or update on Linux (APT) with:

```bash
sudo apt update && sudo apt upgrade
```

**Full Changelog**: [v4.3.0...v4.3.1](https://github.com/Hyggshi-OS-project-center/NexCode/compare/v4.3.0...v4.3.1)

*— Hyggshi OS Developer*