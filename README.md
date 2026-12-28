# Bookmarks Menu

A fast, native-feeling Firefox-style bookmarks dropdown menu for **Chrome**, **Brave**, and other Chromium-based browsers — built with zero external dependencies (Manifest V3).

Hide your Bookmarks Bar (`⌘⇧B` / `Ctrl+Shift+B`) to reclaim vertical space while keeping your full bookmark hierarchy one click (or one shortcut) away in your toolbar.

## Features

- **Expandable Bookmark Tree** — Click folders to expand/collapse inline; remembers open folders between sessions.
- **Bookmarks Bar First (Configurable)** — Shows your Bookmarks Bar items right at the top with `Other Bookmarks` below, or switch to classic root folders in Settings.
- **Instant Search** — Start typing immediately on open to filter across titles, URLs, and folder names; right-click any result to **Reveal in folder**.
- **Full Keyboard Navigation** — `↑`/`↓` to navigate, `→`/`←` to expand/collapse or jump to parent, `Enter` to open, `⌘/Ctrl+Enter` for a background tab, `Shift+Enter` for a new foreground tab, `Esc` to clear search or close.
- **Right-Click Context Menu** — Open in new tab / window / Incognito, copy URL, edit bookmark, delete (with **Undo** toast), open all bookmarks in a folder, create subfolders, rename, or delete folders.
- **Drag-and-Drop Reordering** — Drag bookmarks and folders to reorder or drop into folders (hovering a collapsed folder auto-expands it).
- **Native Light & Dark Mode** — Automatically matches your OS/browser appearance, with manual theme and menu width options inside the popup.

## Local Installation (Chrome / Brave)

1. Open your browser's Extensions page:
   - **Chrome:** `chrome://extensions`
   - **Brave:** `brave://extensions`
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** and select the cloned `bookmarks-menu` folder.
4. Click the **Extensions puzzle icon** in your browser toolbar and **pin** **Bookmarks Menu** so it stays visible right next to your address bar.
5. Hide the Bookmarks Bar with `⌘⇧B` (macOS) or `Ctrl+Shift+B` (Windows/Linux).

## Keyboard Shortcut

By default, the extension suggests `Option+B` (`Alt+B`) to open the dropdown menu from any tab. You can change or assign any shortcut at:
- `chrome://extensions/shortcuts` (or `brave://extensions/shortcuts`)

## Development & Tests

No build step is required — edit any file and click the **Reload** icon on the extension card in `chrome://extensions`.

Run unit tests with Node.js:
```bash
node --test tests/logic.test.mjs
```
