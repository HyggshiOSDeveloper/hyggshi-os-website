---
title: "Introducing Simhi Office: A Lightweight, Offline-First Desktop Suite"
date: 2026-12-30
category: "Announcement"
excerpt: "Meet Simhi Office—an open-source, offline-first office suite built with C++23 and Qt 6, featuring Simhi Word, Simhi Excel, and Simhi PowerPoint."
cover: "/Resources/posts/30-12-2026/simhioffice1.png"
---

We are excited to introduce **Simhi Office**, a fast, lightweight, and **offline-first** desktop office suite built with **C++23** and **Qt 6**, designed with **Debian/Linux** first in mind. No account, no cloud lock-in, and no Internet connection required—and it is completely open source under the **MIT License**.

## Why Simhi Office?

Modern office suites often feel heavy, tied to accounts, and reliant on the cloud. Simhi Office takes a simpler approach: native desktop performance, clean familiar layouts, and full local control over your files.

## What’s Included

### Office Hub
A unified launcher that lets you create new documents, open local files, switch between light and dark themes, configure application settings, and jump right back into your recent documents (up to 10 recent items stored locally via `QSettings`).

![image](/Resources/posts/30-12-2026/simhioffice1.png)

### Simhi Word
A familiar ribbon-based word processor with a true paginated **Print Layout** view:
- **Frameless custom title bar** with Quick Access (Save, Undo, Redo) and a **"Tell me what you want to do…"** command search bar (`Alt+Q`).
- **Full formatting & styles:** fonts, colors, highlight, case switching, format painter, lists, spacing, and a built-in style gallery (Normal, Heading 1–3, Title, Subtitle, Quote).
- **Rich content:** tables (with a contextual **Table Layout** tab), images (with a contextual **Picture Format** tab, corner-handle resizing, rotate, flip, crop, grayscale, and invert), links, page breaks, and symbols.
- **Document tools:** page setup (A3/A4/A5/Letter/Legal, orientation, margins, headers/footers, page numbers), table of contents, auto-numbered captions, navigation pane, CSV mail merge, find/replace (with regex), word count goals, read mode, and focus mode (`F11`).
- **Formats:** open/save `.simhiword`, TXT, Markdown, and HTML (UTF-8); export to PDF, HTML, Markdown, and ODT.

![iamge](/Resources/posts/30-12-2026/simhioffice-word.png)

### Simhi Excel
A fast spreadsheet editor with a matching green ribbon interface:
- **Formula bar**, formatting controls, alignment, number formatting, cell styling, row/column management, and conditional formatting tools.
- Supports `.xlsx`, `.simhiexcel`, `.csv`, `.ods`, `.xls`, and `.tsv` formats alongside familiar keyboard shortcuts and clean light/dark theming.

![image](/Resources/posts/30-12-2026/simhioffice-excel.png)

### Simhi PowerPoint
A streamlined presentation editor built on the same consistent ribbon architecture:
- Slide thumbnails strip, speaker notes panel, editable slide canvas, theme support, and built-in **Slide Show** mode (`F5` / `Shift+F5`).
- Text boxes, shapes, images, font and paragraph formatting, alignment, and layouts (Title Slide, Title & Content, Two Column, Section Header, Blank).
- Native `.simhislides` format with export support for `.pptx`, `.odp`, `.pdf`, `.png`, and `.jpg`.

![image](/Resources/posts/30-12-2026/simhioffice-powerpoint.png)

## Built for Comfort & Consistency

- **Unified UI across all apps:** matching frameless title bars, Quick Access toolbars, `"Tell me what you want to do…"` (`Alt+Q`) search right in the title bar, and consistent ribbon styling.
- **Full Dark Mode** spanning ribbons, icons, menus, toolbars, and dialogs.
- **Bilingual interface:** switch between **Vietnamese (`vi-VN`)** and **English (`en`)** directly from Settings.
- **Safe saving:** writes files using `QSaveFile` and prompts before closing or overwriting unsaved work.

## What’s Next

Simhi Office is currently in **early development (Foundation MVP 0.1)**. Upcoming milestones include:
- Deeper **OOXML** compatibility and round-trip testing for `.docx`, `.xlsx`, and `.pptx`.
- Expanded **ODF** support, richer chart/animation features, and AutoSave/AutoRecover integration.
- Continued UI polish and Debian/AppImage packaging improvements.

Thank you for following the journey—stay tuned for more updates on Simhi Office!