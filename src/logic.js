/**
 * Pure bookmark tree, search, and move-calculation helpers.
 * Kept free of DOM and Chrome API dependencies for easy unit testing.
 */

export function isFolder(node) {
  return Boolean(node) && typeof node.url !== 'string';
}

export function isRootProtectedFolder(node) {
  // Chrome's top-level root ("0") and built-in root folders ("1" Bookmarks Bar, "2" Other, "3" Mobile)
  return !node || node.id === '0' || node.parentId === '0';
}

/**
 * Builds lookup maps and a flat bookmark list from chrome.bookmarks.getTree() output.
 */
export function buildTreeIndex(treeRoots) {
  const root = Array.isArray(treeRoots) ? treeRoots[0] : treeRoots;
  const nodesById = new Map();
  const parentById = new Map();
  const pathById = new Map();
  const allBookmarks = [];

  if (!root) {
    return { root: null, nodesById, parentById, pathById, allBookmarks };
  }

  function walk(node, ancestors) {
    nodesById.set(node.id, node);
    if (node.parentId !== undefined) {
      parentById.set(node.id, node.parentId);
    }
    pathById.set(node.id, ancestors);

    if (isFolder(node)) {
      const nextAncestors = node.id === '0' ? ancestors : [...ancestors, node.title || 'Untitled Folder'];
      const children = node.children || [];
      for (const child of children) {
        walk(child, nextAncestors);
      }
    } else {
      allBookmarks.push(node);
    }
  }

  walk(root, []);
  return { root, nodesById, parentById, pathById, allBookmarks };
}

/**
 * Resolves the built-in Bookmarks Bar and remaining root folders across Chrome/Brave versions.
 */
export function getRootFolders(root) {
  const children = root?.children || [];
  const barFolder =
    children.find((c) => c.folderType === 'bookmarks-bar' || c.id === '1') ||
    children[0] ||
    null;

  const otherFolders = children.filter((c) => c !== barFolder);
  return { barFolder, otherFolders };
}

/**
 * Produces top-level render sections based on user layout preference.
 * Each section is an array of BookmarkTreeNode items; sections are separated by a divider.
 */
export function getTopLevelSections(root, layout = 'bookmarks-bar-top') {
  if (!root || !Array.isArray(root.children)) {
    return [];
  }

  const { barFolder, otherFolders } = getRootFolders(root);

  if (layout === 'show-roots') {
    const visibleRoots = root.children.filter((folder, idx) => {
      // Always show Bookmarks Bar and Other Bookmarks; hide empty Mobile/Managed folders
      if (idx < 2 || folder.id === '1' || folder.id === '2') return true;
      return Array.isArray(folder.children) && folder.children.length > 0;
    });
    return visibleRoots.length > 0 ? [visibleRoots] : [];
  }

  // Default: 'bookmarks-bar-top'
  const sections = [];
  const barItems = barFolder?.children || [];
  if (barItems.length > 0) {
    sections.push(barItems);
  }

  const secondaryFolders = otherFolders.filter((folder) => {
    // Always keep Other Bookmarks visible so users can access or drop into it; hide empty Mobile folder
    if (folder.folderType === 'other' || folder.id === '2') return true;
    return Array.isArray(folder.children) && folder.children.length > 0;
  });

  if (secondaryFolders.length > 0) {
    sections.push(secondaryFolders);
  }

  return sections;
}

/**
 * Multi-token case-insensitive bookmark search with simple relevance scoring.
 */
export function searchBookmarks(allBookmarks, pathById, rawQuery) {
  const trimmed = (rawQuery || '').trim().toLowerCase();
  if (!trimmed) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const results = [];

  for (const node of allBookmarks) {
    const title = node.title || '';
    const url = node.url || '';
    const pathParts = pathById.get(node.id) || [];
    const pathText = pathParts.join(' › ');

    const titleLower = title.toLowerCase();
    const urlLower = url.toLowerCase();
    const pathLower = pathText.toLowerCase();

    let score = 0;
    let matchedAll = true;

    for (const token of tokens) {
      const inTitle = titleLower.indexOf(token);
      const inUrl = urlLower.indexOf(token);
      const inPath = pathLower.indexOf(token);

      if (inTitle === -1 && inUrl === -1 && inPath === -1) {
        matchedAll = false;
        break;
      }

      if (inTitle === 0) {
        score += 12;
      } else if (inTitle > 0) {
        score += 7;
      }
      if (inUrl !== -1) {
        score += 3;
      }
      if (inPath !== -1) {
        score += 1;
      }
    }

    if (matchedAll) {
      results.push({
        node,
        breadcrumb: pathText,
        score,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.node.title || a.node.url || '').localeCompare(b.node.title || b.node.url || '');
  });

  return results;
}

/**
 * Returns true if targetId is sourceId itself or a descendant of sourceId.
 */
export function isDescendantOrSelf(parentById, sourceId, targetId) {
  if (!sourceId || !targetId) return false;
  if (sourceId === targetId) return true;
  let current = parentById.get(targetId);
  const visited = new Set([targetId]);
  while (current !== undefined) {
    if (current === sourceId) return true;
    if (visited.has(current)) break;
    visited.add(current);
    current = parentById.get(current);
  }
  return false;
}

/**
 * Computes the chrome.bookmarks.move destination ({ parentId, index? }) for a drag-and-drop operation.
 * Returns null if the drop is invalid or a no-op.
 *
 * Note on Chromium chrome.bookmarks.move(id, { parentId, index }):
 * Chromium expects the pre-removal index in the parent's children array and internally
 * decrements index by 1 when moving downward within the same parent.
 */
export function computeMoveDestination({ sourceNode, targetNode, position, parentById }) {
  if (!sourceNode || !targetNode) return null;
  if (isRootProtectedFolder(sourceNode)) return null;
  if (sourceNode.id === targetNode.id) return null;

  // Prevent dropping a folder into itself or any of its descendants
  if (isFolder(sourceNode) && isDescendantOrSelf(parentById, sourceNode.id, targetNode.id)) {
    return null;
  }

  if (position === 'into') {
    if (!isFolder(targetNode)) return null;
    if (sourceNode.parentId === targetNode.id) {
      // Moving into its current parent appends to end; skip if already last child
      const siblings = targetNode.children || [];
      if (siblings.length > 0 && siblings[siblings.length - 1].id === sourceNode.id) {
        return null;
      }
    }
    return { parentId: targetNode.id };
  }

  if (position !== 'before' && position !== 'after') {
    return null;
  }

  // Cannot drop before/after a root-level built-in folder (parentId === '0')
  if (isRootProtectedFolder(targetNode)) {
    return null;
  }

  const parentId = targetNode.parentId;
  const targetIndex = typeof targetNode.index === 'number' ? targetNode.index : 0;
  const rawIndex = position === 'before' ? targetIndex : targetIndex + 1;

  // No-op check when reordering within the same parent
  if (
    sourceNode.parentId === parentId &&
    typeof sourceNode.index === 'number' &&
    (rawIndex === sourceNode.index || rawIndex === sourceNode.index + 1)
  ) {
    return null;
  }

  return { parentId, index: rawIndex };
}

/**
 * Counts direct child bookmarks (non-folders) inside a folder node.
 */
export function getDirectBookmarks(folderNode) {
  if (!folderNode || !Array.isArray(folderNode.children)) return [];
  return folderNode.children.filter((child) => !isFolder(child));
}

/**
 * Counts all descendant items (bookmarks + subfolders) inside a folder node.
 */
export function countDescendants(folderNode) {
  if (!folderNode || !Array.isArray(folderNode.children)) return 0;
  let total = 0;
  for (const child of folderNode.children) {
    total += 1;
    if (isFolder(child)) {
      total += countDescendants(child);
    }
  }
  return total;
}

/**
 * Escapes HTML special characters and wraps query tokens in <mark> elements.
 */
export function highlightText(text, rawQuery) {
  const safeText = String(text || '');
  const tokens = (rawQuery || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (tokens.length === 0) {
    return escapeHtml(safeText);
  }

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = safeText.split(regex);
  return parts
    .map((part, i) => (i % 2 === 1 ? `<mark class="search-match">${escapeHtml(part)}</mark>` : escapeHtml(part)))
    .join('');
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats a bookmark URL cleanly for secondary display (strips protocol & trailing slash).
 */
export function formatDisplayUrl(rawUrl) {
  if (!rawUrl) return '';
  return rawUrl.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}
