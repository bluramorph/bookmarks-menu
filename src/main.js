/**
 * Bookmarks Menu Popup — Main Entry Point
 */

import {
  buildTreeIndex,
  getDirectBookmarks,
  getRootFolders,
  getTopLevelSections,
  isFolder,
  searchBookmarks,
} from './logic.js';
import {
  DEFAULT_SETTINGS,
  loadExpandedFolders,
  loadSettings,
  saveExpandedFolders,
  saveSettings,
} from './storage.js';
import {
  createBookmark,
  getAssignedShortcut,
  getBookmarkTree,
  moveBookmark,
  onBookmarksChanged,
  openBookmarkUrl,
  openBrowserPage,
  openMultipleUrls,
  removeBookmark,
  updateBookmark,
} from './bookmarks-api.js';
import {
  renderSearchResults,
  renderTree,
  updateSelectionHighlight,
} from './tree-view.js';
import { setupKeyboardNavigation } from './keyboard.js';
import { createContextMenu, createModal } from './context-menu.js';
import { setupDragAndDrop } from './drag-drop.js';

const els = {
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  treeContainer: document.getElementById('tree-container'),
  treeRoot: document.getElementById('tree-root'),
  emptyState: document.getElementById('empty-state'),
  btnManage: document.getElementById('btn-manage'),
  btnCollapseAll: document.getElementById('btn-collapse-all'),
  btnSettings: document.getElementById('btn-settings'),
  settingsPanel: document.getElementById('settings-panel'),
  btnSettingsBack: document.getElementById('btn-settings-back'),
  btnShortcuts: document.getElementById('btn-shortcuts'),
  shortcutDisplay: document.getElementById('shortcut-display'),
  contextMenu: document.getElementById('context-menu'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalTitle: document.getElementById('modal-title'),
  modalForm: document.getElementById('modal-form'),
  modalFields: document.getElementById('modal-fields'),
  modalMessage: document.getElementById('modal-message'),
  modalCancel: document.getElementById('modal-cancel'),
  modalConfirm: document.getElementById('modal-confirm'),
  toast: document.getElementById('toast'),
};

const state = {
  settings: { ...DEFAULT_SETTINGS },
  expandedSet: new Set(),
  index: buildTreeIndex([]),
  query: '',
  selectedId: null,
};

let toastTimer = null;
let reloadTimer = null;

function showToast(message, action = null) {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  els.toast.innerHTML = '';
  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  els.toast.appendChild(textSpan);

  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', async () => {
      els.toast.classList.add('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      await action.onClick();
    });
    els.toast.appendChild(btn);
  }

  els.toast.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
    toastTimer = null;
  }, action ? 5000 : 2200);
}

function applyVisualSettings() {
  document.body.dataset.theme = state.settings.theme;
  document.body.dataset.width = state.settings.popupWidth;

  document.querySelectorAll('.segmented').forEach((group) => {
    const key = group.dataset.setting;
    const val = state.settings[key];
    group.querySelectorAll('.segmented-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.value === val);
    });
  });
}

function updateCollapseAllButton() {
  const hasExpanded = state.expandedSet.size > 0 && state.query.trim().length === 0;
  els.btnCollapseAll.disabled = !hasExpanded;
}

function render() {
  const trimmed = state.query.trim();
  els.searchClear.classList.toggle('hidden', trimmed.length === 0);

  if (trimmed.length > 0) {
    const results = searchBookmarks(state.index.allBookmarks, state.index.pathById, trimmed);
    if (state.selectedId && !results.some((r) => r.node.id === state.selectedId)) {
      state.selectedId = results[0]?.node.id || null;
    }
    renderSearchResults({
      treeRoot: els.treeRoot,
      emptyState: els.emptyState,
      results,
      query: trimmed,
      selectedId: state.selectedId,
    });
  } else {
    const sections = getTopLevelSections(state.index.root, state.settings.rootLayout);
    renderTree({
      treeRoot: els.treeRoot,
      emptyState: els.emptyState,
      sections,
      expandedSet: state.expandedSet,
      selectedId: state.selectedId,
    });
  }

  updateCollapseAllButton();
}

async function reloadBookmarks() {
  const tree = await getBookmarkTree();
  state.index = buildTreeIndex(tree);

  // Prune any expanded folder IDs that no longer exist
  let pruned = false;
  for (const id of Array.from(state.expandedSet)) {
    const node = state.index.nodesById.get(id);
    if (!node || !isFolder(node)) {
      state.expandedSet.delete(id);
      pruned = true;
    }
  }
  if (pruned) {
    saveExpandedFolders(state.expandedSet);
  }

  render();
}

function scheduleReloadBookmarks() {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    reloadBookmarks();
  }, 40);
}

function selectId(id, { scroll = true } = {}) {
  state.selectedId = id;
  updateSelectionHighlight(els.treeRoot, id, { scroll });
}

function toggleFolder(folderId, forceExpanded) {
  const shouldExpand =
    typeof forceExpanded === 'boolean' ? forceExpanded : !state.expandedSet.has(folderId);

  if (shouldExpand) {
    state.expandedSet.add(folderId);
  } else {
    state.expandedSet.delete(folderId);
  }
  saveExpandedFolders(state.expandedSet);
  render();
}

async function handleOpenBookmark(node, { metaKey = false, ctrlKey = false, shiftKey = false, middleClick = false } = {}) {
  if (!node?.url) return;

  if (middleClick || metaKey || ctrlKey) {
    await openBookmarkUrl(node.url, 'background-tab');
    return;
  }

  if (shiftKey) {
    await openBookmarkUrl(node.url, 'new-tab');
    window.close();
    return;
  }

  await openBookmarkUrl(node.url, state.settings.openBehavior);
  window.close();
}

async function handleOpenFolderAll(folderNode) {
  const bookmarks = getDirectBookmarks(folderNode);
  if (bookmarks.length === 0) return;
  await openMultipleUrls(bookmarks.map((b) => b.url));
  window.close();
}

function revealBookmarkInTree(node) {
  if (!node) return;
  const barFolderId = getRootFolders(state.index.root).barFolder?.id;
  // Walk up parent chain and expand every ancestor folder
  let current = state.index.parentById.get(node.id);
  while (current && current !== '0') {
    if (state.settings.rootLayout === 'bookmarks-bar-top' && current === barFolderId) {
      break;
    }
    state.expandedSet.add(current);
    current = state.index.parentById.get(current);
  }
  saveExpandedFolders(state.expandedSet);

  state.query = '';
  els.searchInput.value = '';
  state.selectedId = node.id;
  render();
  updateSelectionHighlight(els.treeRoot, node.id, { scroll: true });
}

// ---------- Modals & Context Menu ----------

const modal = createModal({
  backdropEl: els.modalBackdrop,
  titleEl: els.modalTitle,
  formEl: els.modalForm,
  fieldsEl: els.modalFields,
  messageEl: els.modalMessage,
  cancelBtn: els.modalCancel,
  confirmBtn: els.modalConfirm,
});

const contextMenu = createContextMenu({
  menuEl: els.contextMenu,
  onAction: async (action, node) => {
    if (!node) return;

    switch (action) {
      case 'open-new-tab':
        await openBookmarkUrl(node.url, 'new-tab');
        window.close();
        break;
      case 'open-new-window':
        await openBookmarkUrl(node.url, 'new-window');
        window.close();
        break;
      case 'open-incognito':
        try {
          await openBookmarkUrl(node.url, 'incognito');
          window.close();
        } catch {
          showToast('Enable Incognito access in extension settings');
        }
        break;
      case 'copy-url':
        try {
          await navigator.clipboard.writeText(node.url || '');
          showToast('URL copied');
        } catch {
          showToast('Could not copy URL');
        }
        break;
      case 'reveal-in-tree':
        revealBookmarkInTree(node);
        break;
      case 'edit-bookmark':
        modal.openEditBookmark(node, async ({ title, url }) => {
          await updateBookmark(node.id, { title, url });
          await reloadBookmarks();
          showToast('Bookmark updated');
        });
        break;
      case 'delete-bookmark': {
        const snapshot = {
          parentId: node.parentId,
          index: node.index,
          title: node.title,
          url: node.url,
        };
        await removeBookmark(node.id, false);
        await reloadBookmarks();
        showToast('Bookmark deleted', {
          label: 'Undo',
          onClick: async () => {
            await createBookmark(snapshot);
            await reloadBookmarks();
          },
        });
        break;
      }
      case 'open-all':
        await handleOpenFolderAll(node);
        break;
      case 'new-folder':
        modal.openNewFolder(node, async (title) => {
          await createBookmark({ parentId: node.id, title });
          state.expandedSet.add(node.id);
          await saveExpandedFolders(state.expandedSet);
          await reloadBookmarks();
          showToast('Folder created');
        });
        break;
      case 'rename-folder':
        modal.openRenameFolder(node, async (title) => {
          await updateBookmark(node.id, { title });
          await reloadBookmarks();
          showToast('Folder renamed');
        });
        break;
      case 'delete-folder':
        modal.openConfirmDeleteFolder(node, async () => {
          await removeBookmark(node.id, true);
          state.expandedSet.delete(node.id);
          await saveExpandedFolders(state.expandedSet);
          await reloadBookmarks();
          showToast('Folder deleted');
        });
        break;
      default:
        break;
    }
  },
});

// ---------- Settings Panel ----------

function openSettings() {
  contextMenu.close();
  els.settingsPanel.classList.remove('hidden');
  els.btnSettings.setAttribute('aria-expanded', 'true');
  els.btnSettingsBack.focus();
}

function closeSettings() {
  els.settingsPanel.classList.add('hidden');
  els.btnSettings.setAttribute('aria-expanded', 'false');
  els.searchInput.focus();
}

function isSettingsOpen() {
  return !els.settingsPanel.classList.contains('hidden');
}

// ---------- Event Wiring ----------

els.searchInput.addEventListener('input', () => {
  state.query = els.searchInput.value;
  state.selectedId = null;
  render();
});

els.searchClear.addEventListener('click', () => {
  state.query = '';
  els.searchInput.value = '';
  state.selectedId = null;
  render();
  els.searchInput.focus();
});

// Prevent browser autoscroll circle on middle-click over tree rows
els.treeRoot.addEventListener('mousedown', (e) => {
  if (e.button === 1 && e.target.closest('.tree-row')) {
    e.preventDefault();
  }
});

els.treeRoot.addEventListener('click', async (e) => {
  const row = e.target.closest('.tree-row');
  if (!row) return;
  const node = state.index.nodesById.get(row.dataset.id);
  if (!node) return;

  selectId(node.id, { scroll: false });

  if (isFolder(node)) {
    if (e.metaKey || e.ctrlKey) {
      await handleOpenFolderAll(node);
    } else {
      toggleFolder(node.id);
    }
  } else {
    await handleOpenBookmark(node, {
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey,
    });
  }
});

els.treeRoot.addEventListener('auxclick', async (e) => {
  if (e.button !== 1) return;
  const row = e.target.closest('.tree-row');
  if (!row) return;
  const node = state.index.nodesById.get(row.dataset.id);
  if (!node) return;

  e.preventDefault();
  if (isFolder(node)) {
    await handleOpenFolderAll(node);
  } else {
    await handleOpenBookmark(node, { middleClick: true });
  }
});

els.treeRoot.addEventListener('contextmenu', (e) => {
  const row = e.target.closest('.tree-row');
  if (!row) return;
  const node = state.index.nodesById.get(row.dataset.id);
  if (!node) return;

  e.preventDefault();
  selectId(node.id, { scroll: false });
  contextMenu.open(node, e.clientX, e.clientY, {
    isSearching: state.query.trim().length > 0,
  });
});

els.treeContainer.addEventListener('scroll', () => {
  contextMenu.close();
});

els.btnManage.addEventListener('click', () => {
  openBrowserPage('chrome://bookmarks');
});

els.btnCollapseAll.addEventListener('click', () => {
  if (state.expandedSet.size === 0) return;
  state.expandedSet.clear();
  saveExpandedFolders(state.expandedSet);
  render();
});

els.btnSettings.addEventListener('click', () => {
  if (isSettingsOpen()) {
    closeSettings();
  } else {
    openSettings();
  }
});

els.btnSettingsBack.addEventListener('click', closeSettings);

els.btnShortcuts.addEventListener('click', () => {
  openBrowserPage('chrome://extensions/shortcuts');
});

document.querySelectorAll('.segmented').forEach((group) => {
  group.addEventListener('click', async (e) => {
    const btn = e.target.closest('.segmented-btn');
    if (!btn) return;
    const key = group.dataset.setting;
    const val = btn.dataset.value;
    if (state.settings[key] === val) return;

    state.settings = { ...state.settings, [key]: val };
    applyVisualSettings();
    await saveSettings(state.settings);
    render();
  });
});

// Keyboard navigation
setupKeyboardNavigation({
  treeRoot: els.treeRoot,
  searchInput: els.searchInput,
  getState: () => state,
  onSelectId: selectId,
  onToggleFolder: toggleFolder,
  onOpenBookmark: handleOpenBookmark,
  onOpenFolderAll: handleOpenFolderAll,
  onClearSearch: () => {
    state.query = '';
    els.searchInput.value = '';
    state.selectedId = null;
    render();
    els.searchInput.focus();
  },
  isModalOpen: () => modal.isOpen(),
  closeModal: () => modal.close(),
  isContextMenuOpen: () => contextMenu.isOpen(),
  handleContextMenuKeydown: (e) => contextMenu.handleKeydown(e),
  isSettingsOpen,
  closeSettings,
});

// Drag and drop
setupDragAndDrop({
  treeRoot: els.treeRoot,
  getState: () => state,
  onExpandFolder: (folderId) => {
    if (!state.expandedSet.has(folderId)) {
      toggleFolder(folderId, true);
    }
  },
  onMove: async (sourceId, destination) => {
    try {
      await moveBookmark(sourceId, destination);
      // If dropped into a collapsed folder, expand it so the moved item stays visible
      if (destination.index === undefined && !state.expandedSet.has(destination.parentId)) {
        state.expandedSet.add(destination.parentId);
        await saveExpandedFolders(state.expandedSet);
      }
      await reloadBookmarks();
    } catch {
      showToast('Could not move item');
    }
  },
});

// ---------- Initialize ----------

async function init() {
  const [settings, expandedSet, tree, shortcut] = await Promise.all([
    loadSettings(),
    loadExpandedFolders(),
    getBookmarkTree(),
    getAssignedShortcut(),
  ]);

  state.settings = settings;
  state.expandedSet = expandedSet;
  state.index = buildTreeIndex(tree);
  els.shortcutDisplay.textContent = shortcut;

  applyVisualSettings();
  render();
  els.searchInput.focus();

  onBookmarksChanged(scheduleReloadBookmarks);
}

init();
