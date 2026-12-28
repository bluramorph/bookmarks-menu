/**
 * Full keyboard navigation for the bookmark tree, search bar, overlays, and shortcuts.
 */

import { isFolder } from './logic.js';

export function setupKeyboardNavigation({
  treeRoot,
  searchInput,
  getState,
  onSelectId,
  onToggleFolder,
  onOpenBookmark,
  onOpenFolderAll,
  onClearSearch,
  isModalOpen,
  closeModal,
  isContextMenuOpen,
  handleContextMenuKeydown,
  isSettingsOpen,
  closeSettings,
}) {
  function getVisibleRows() {
    return Array.from(treeRoot.querySelectorAll('.tree-row'));
  }

  function moveSelection(delta) {
    const rows = getVisibleRows();
    if (rows.length === 0) return;

    const { selectedId } = getState();
    const currentIdx = rows.findIndex((r) => r.dataset.id === selectedId);
    let nextIdx;

    if (currentIdx === -1) {
      nextIdx = delta > 0 ? 0 : rows.length - 1;
    } else {
      nextIdx = Math.max(0, Math.min(rows.length - 1, currentIdx + delta));
    }

    onSelectId(rows[nextIdx].dataset.id, { scroll: true });
  }

  document.addEventListener('keydown', (e) => {
    // 1. Modal takes highest priority
    if (isModalOpen()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
      return;
    }

    // 2. Context menu takes second priority
    if (isContextMenuOpen()) {
      handleContextMenuKeydown(e);
      return;
    }

    // 3. Settings overlay takes third priority
    if (isSettingsOpen()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
      return;
    }

    const state = getState();
    const isSearching = state.query.trim().length > 0;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(1);
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
      return;
    }

    // Left / Right expand, collapse, and traverse folders when not actively editing a search query
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !isSearching) {
      const selectedNode = state.selectedId ? state.index.nodesById.get(state.selectedId) : null;
      if (!selectedNode) return;

      e.preventDefault();
      if (e.key === 'ArrowRight') {
        if (isFolder(selectedNode)) {
          if (!state.expandedSet.has(selectedNode.id)) {
            onToggleFolder(selectedNode.id, true);
          } else if (selectedNode.children?.length > 0) {
            onSelectId(selectedNode.children[0].id, { scroll: true });
          }
        }
      } else {
        // ArrowLeft
        if (isFolder(selectedNode) && state.expandedSet.has(selectedNode.id)) {
          onToggleFolder(selectedNode.id, false);
        } else if (selectedNode.parentId) {
          // Jump to parent folder if visible in current tree
          const parentRow = treeRoot.querySelector(
            `.tree-row[data-id="${CSS.escape(selectedNode.parentId)}"]`
          );
          if (parentRow) {
            onSelectId(selectedNode.parentId, { scroll: true });
          }
        }
      }
      return;
    }

    if (e.key === 'Enter') {
      const rows = getVisibleRows();
      if (rows.length === 0) return;

      let targetId = state.selectedId;
      if (!targetId && isSearching) {
        targetId = rows[0].dataset.id;
      }
      if (!targetId) return;

      const node = state.index.nodesById.get(targetId);
      if (!node) return;

      e.preventDefault();
      if (isFolder(node)) {
        if (e.metaKey || e.ctrlKey) {
          onOpenFolderAll(node);
        } else {
          onToggleFolder(node.id);
        }
      } else {
        onOpenBookmark(node, {
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
        });
      }
      return;
    }

    if (e.key === 'Escape') {
      if (isSearching) {
        e.preventDefault();
        onClearSearch();
      } else {
        window.close();
      }
      return;
    }

    // Printable character while focus is elsewhere -> focus search input so typing filters immediately
    if (
      document.activeElement !== searchInput &&
      e.key.length === 1 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      searchInput.focus();
    }
  });
}
