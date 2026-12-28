/**
 * Native HTML5 drag-and-drop controller for reordering bookmarks and moving into folders.
 * Includes 3-zone drop detection on folders, hover auto-expand, and cycle prevention.
 */

import {
  computeMoveDestination,
  isFolder,
  isRootProtectedFolder,
} from './logic.js';

const AUTO_EXPAND_DELAY_MS = 500;

export function setupDragAndDrop({
  treeRoot,
  getState,
  onExpandFolder,
  onMove,
}) {
  let draggingId = null;
  let currentDropRow = null;
  let currentDropPosition = null;
  let currentDestination = null;
  let autoExpandTimer = null;
  let autoExpandTargetId = null;

  function clearAutoExpand() {
    if (autoExpandTimer) {
      clearTimeout(autoExpandTimer);
      autoExpandTimer = null;
    }
    autoExpandTargetId = null;
  }

  function clearDropIndicator() {
    if (currentDropRow) {
      currentDropRow.classList.remove('drop-before', 'drop-after', 'drop-into');
      currentDropRow = null;
    }
    currentDropPosition = null;
    currentDestination = null;
  }

  function computePosition(row, clientY, targetNode) {
    const rect = row.getBoundingClientRect();
    const ratio = (clientY - rect.top) / Math.max(rect.height, 1);

    if (isFolder(targetNode)) {
      if (isRootProtectedFolder(targetNode)) {
        return 'into';
      }
      if (ratio < 0.25) return 'before';
      if (ratio > 0.75) return 'after';
      return 'into';
    }

    return ratio < 0.5 ? 'before' : 'after';
  }

  treeRoot.addEventListener('dragstart', (e) => {
    const state = getState();
    if (state.query.trim().length > 0) {
      e.preventDefault();
      return;
    }

    const row = e.target.closest('.tree-row');
    if (!row || !row.draggable) {
      e.preventDefault();
      return;
    }

    const id = row.dataset.id;
    const node = state.index.nodesById.get(id);
    if (!node || isRootProtectedFolder(node)) {
      e.preventDefault();
      return;
    }

    draggingId = id;
    row.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  });

  treeRoot.addEventListener('dragover', (e) => {
    if (!draggingId) return;

    const state = getState();
    if (state.query.trim().length > 0) return;

    const row = e.target.closest('.tree-row');
    if (!row) {
      clearDropIndicator();
      clearAutoExpand();
      return;
    }

    const targetId = row.dataset.id;
    const sourceNode = state.index.nodesById.get(draggingId);
    const targetNode = state.index.nodesById.get(targetId);
    if (!sourceNode || !targetNode) {
      clearDropIndicator();
      clearAutoExpand();
      return;
    }

    const position = computePosition(row, e.clientY, targetNode);
    const destination = computeMoveDestination({
      sourceNode,
      targetNode,
      position,
      parentById: state.index.parentById,
    });

    if (!destination) {
      clearDropIndicator();
      clearAutoExpand();
      return;
    }

    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    if (currentDropRow !== row || currentDropPosition !== position) {
      clearDropIndicator();
      currentDropRow = row;
      currentDropPosition = position;
      currentDestination = destination;
      row.classList.add(`drop-${position}`);
    } else {
      currentDestination = destination;
    }

    // Auto-expand collapsed folders when hovering 'into' them
    if (position === 'into' && isFolder(targetNode) && !state.expandedSet.has(targetId)) {
      if (autoExpandTargetId !== targetId) {
        clearAutoExpand();
        autoExpandTargetId = targetId;
        autoExpandTimer = setTimeout(() => {
          onExpandFolder(targetId);
          autoExpandTimer = null;
          autoExpandTargetId = null;
        }, AUTO_EXPAND_DELAY_MS);
      }
    } else {
      clearAutoExpand();
    }
  });

  treeRoot.addEventListener('dragleave', (e) => {
    if (!treeRoot.contains(e.relatedTarget)) {
      clearDropIndicator();
      clearAutoExpand();
    }
  });

  treeRoot.addEventListener('drop', async (e) => {
    if (!draggingId || !currentDestination) return;
    e.preventDefault();
    const sourceId = draggingId;
    const destination = currentDestination;

    clearDropIndicator();
    clearAutoExpand();
    draggingId = null;

    await onMove(sourceId, destination);
  });

  treeRoot.addEventListener('dragend', () => {
    const draggingRow = treeRoot.querySelector('.tree-row.is-dragging');
    if (draggingRow) {
      draggingRow.classList.remove('is-dragging');
    }
    draggingId = null;
    clearDropIndicator();
    clearAutoExpand();
  });
}
