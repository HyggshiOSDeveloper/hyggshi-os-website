---
title: "Introducing NexCode IDE Insider: Dedicated Builds, CI & Separate Update Channels"
date: 2026-12-29
category: "Announcement"
excerpt: "NexCode IDE now has a dedicated Insider branch with automated CI/CD, date-stamped prerelease versioning (e.g. 4.4.0-insider.20261229), and strict Stable vs Insider update channel separation."
cover: "/Resources/posts/29-12-2026/image.png"
---

To keep **NexCode IDE** stable for everyday coding while moving faster on new features, we are officially launching the **NexCode IDE Insider** channel.

## What's New with Insider

### 1. Dedicated `Insider` Branch & CI Workflow
We added a dedicated GitHub Actions workflow (`.github/workflows/Insider.yml`) that runs automatically on every push and pull request to the `Insider` branch:

- **Automated Checks**: runs `npm run typecheck` and the full test suite (`npm test`), including Extension Host, VSIX/HSIXET, icon theme, security boundary, and update channel tests.
- **Cross-Platform Builds**: builds **Linux** (`.AppImage`, `.deb`) and **Windows** (`NSIS`, `Portable`) artifacts on **Node.js 22** only after tests pass.
- **No Unreviewed Releases**: Insider builds are uploaded as workflow artifacts and never overwrite `main` or publish a Stable `Latest` release.

### 2. Clear Insider Build Numbering
Every Insider build automatically computes a date-stamped prerelease version without modifying `package.json` in git:

```text
<major>.<next_minor>.0-insider.<YYYYMMDD>
```

For example: **`4.4.0-insider.20261229`**.

### 3. Strict Update Channel Separation
We hardened `UpdateService` so **Stable** and **Insider** never accidentally cross over:

- **Stable** strictly ignores prerelease and `-insider` tags.
- **Insider** only checks prerelease / `-insider` builds (no fallback to Stable).
- Version comparison properly ranks newer Insider builds (`4.4.0-insider.20261229 > 4.4.0-insider.20261228`) and Stable over prerelease (`4.4.0 > 4.4.0-insider.20261228`).

### 4. Safer `main` Branch Workflow
New features and experiments now land on `Insider` first. Only changes that pass CI and are ready for general use are merged into `main` via Pull Request for the next Stable release.

## How to Follow or Contribute

- Browse the `Insider` branch on [GitHub](https://github.com/Hyggshi-OS-project-center/NexCode/tree/Insider).
- Track upcoming builds in [GitHub Actions](https://github.com/Hyggshi-OS-project-center/NexCode/actions).
- Stay on Stable releases from the [Releases page](https://github.com/Hyggshi-OS-project-center/NexCode/releases).