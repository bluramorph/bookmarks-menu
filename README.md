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

## Installation (Chrome / Brave)

### Option A: From a GitHub Release (No Git Required)

1. Download `bookmarks-menu-vX.Y.Z.zip` from the **Releases** page.
2. Unzip it into a permanent folder (for example, `~/Extensions/bookmarks-menu`).
3. Open your browser's Extensions page:
   - **Chrome:** `chrome://extensions`
   - **Brave:** `brave://extensions`
4. Enable **Developer mode** (toggle in the top-right corner).
5. Click **Load unpacked** and select the unzipped `bookmarks-menu` folder.
6. Click the **Extensions puzzle icon** in your browser toolbar and **pin** **Bookmarks Menu** so it stays visible right next to your address bar.
7. Hide the Bookmarks Bar with `⌘⇧B` (macOS) or `Ctrl+Shift+B` (Windows/Linux).

> **Updating to a new version:** Unzip the new release **over the same folder** and click the **Reload** icon on the extension card in `chrome://extensions`. Keeping the same folder path preserves your settings and expanded folder state.

### Option B: From a Local Clone

Clone this repository, open `chrome://extensions` or `brave://extensions`, enable **Developer mode**, click **Load unpacked**, and select the cloned `bookmarks-menu` folder.

## Keyboard Shortcut

By default, the extension suggests `Option+B` (`Alt+B`) to open the dropdown menu from any tab. You can change or assign any shortcut at:
- `chrome://extensions/shortcuts` (or `brave://extensions/shortcuts`)

## Packaging & Releases

Build a clean release zip locally (written to `dist/`):
```bash
./scripts/package.sh
```

To publish a new GitHub Release automatically via GitHub Actions:
1. Bump `"version"` in `manifest.json` (for example, `"1.0.1"`) and commit your changes.
2. Tag and push:
   ```bash
   git tag v1.0.1
   git push && git push --tags
   ```
GitHub Actions will run the unit tests, verify the tag matches `manifest.json`, build `bookmarks-menu-v1.0.1.zip`, and publish a GitHub Release with the zip attached. You can also trigger the **Release Extension** workflow manually from the Actions tab.

## Development & Tests

No build step is required — edit any file and click the **Reload** icon on the extension card in `chrome://extensions`.

Run unit tests with Node.js:
```bash
node --test tests/logic.test.mjs
```
