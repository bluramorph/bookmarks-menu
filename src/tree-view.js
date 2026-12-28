/**
 * Renders the expandable bookmark tree and flat search results list.
 */

import {
  escapeHtml,
  formatDisplayUrl,
  highlightText,
  isFolder,
  isRootProtectedFolder,
} from './logic.js';
import { getFaviconUrl } from './bookmarks-api.js';

const INDENT_PX = 16;
const BASE_PAD_PX = 8;

const CHEVRON_SVG = `<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M4.25 2.5L7.75 6l-3.5 3.5"/></svg>`;

const FOLDER_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" d="M1.75 4.25A1.5 1.5 0 0 1 3.25 2.75h2.9c.4 0 .78.16 1.06.44l.85.85c.19.19.44.3.71.3h3.98a1.5 1.5 0 0 1 1.5 1.5v5.9a1.5 1.5 0 0 1-1.5 1.5h-9.5a1.5 1.5 0 0 1-1.5-1.5v-7.5z"/></svg>`;

const BOOKMARKS_BAR_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.75" y="2.5" width="12.5" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.35"/><path fill="currentColor" d="M8 5.2l.83 1.72 1.9.27-1.38 1.33.33 1.89L8 9.52l-1.68.89.33-1.89-1.38-1.33 1.9-.27L8 5.2z"/></svg>`;

const GLOBE_SVG = `<svg class="row-favicon-fallback" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.3"/><path fill="none" stroke="currentColor" stroke-width="1.2" d="M2.4 8h11.2M8 2c1.7 1.7 2.5 3.7 2.5 6S9.7 12.3 8 14M8 2C6.3 3.7 5.5 5.7 5.5 8s.8 4.3 2.5 6"/></svg>`;

function createFaviconElement(url) {
  const wrapper = document.createElement('span');
  wrapper.className = 'row-icon';

  const faviconUrl = getFaviconUrl(url);
  if (faviconUrl) {
    const img = document.createElement('img');
    img.className = 'row-favicon';
    img.src = faviconUrl;
    img.alt = '';
    img.width = 16;
    img.height = 16;
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      wrapper.innerHTML = GLOBE_SVG;
    });
    wrapper.appendChild(img);
  } else {
    wrapper.innerHTML = GLOBE_SVG;
  }

  return wrapper;
}

function createTreeGuides(depth) {
  if (depth <= 0) return null;
  const guides = document.createElement('span');
  guides.className = 'tree-guides';
  guides.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < depth; i++) {
    const line = document.createElement('span');
    line.className = 'tree-guide-line';
    line.style.left = `${BASE_PAD_PX + i * INDENT_PX + 7}px`;
    guides.appendChild(line);
  }
  return guides;
}

function createTreeRow(node, depth, expandedSet, selectedId) {
  const folder = isFolder(node);
  const expanded = folder && expandedSet.has(node.id);
  const row = document.createElement('div');
  row.className = `tree-row ${folder ? 'is-folder' : 'is-bookmark'}${expanded ? ' is-expanded' : ''}${selectedId === node.id ? ' is-selected' : ''}`;
  row.setAttribute('role', 'treeitem');
  row.dataset.id = node.id;
  row.dataset.type = folder ? 'folder' : 'bookmark';
  row.dataset.depth = String(depth);
  if (node.parentId !== undefined) {
    row.dataset.parentId = node.parentId;
  }
  if (folder) {
    row.setAttribute('aria-expanded', String(expanded));
  }

  row.style.paddingLeft = `${BASE_PAD_PX + depth * INDENT_PX}px`;

  // Root built-in folders cannot be dragged themselves, though items can be dropped into them
  if (!isRootProtectedFolder(node)) {
    row.draggable = true;
  }

  const guides = createTreeGuides(depth);
  if (guides) {
    row.appendChild(guides);
  }

  if (folder) {
    const chevron = document.createElement('span');
    chevron.className = 'tree-chevron';
    chevron.innerHTML = CHEVRON_SVG;
    row.appendChild(chevron);

    const icon = document.createElement('span');
    icon.className = 'row-icon folder-icon';
    icon.innerHTML =
      node.folderType === 'bookmarks-bar' || node.id === '1'
        ? BOOKMARKS_BAR_SVG
        : FOLDER_SVG;
    row.appendChild(icon);

    const label = document.createElement('span');
    label.className = 'row-label';
    label.textContent = node.title || 'Untitled Folder';
    row.appendChild(label);

    const childCount = Array.isArray(node.children) ? node.children.length : 0;
    if (childCount > 0) {
      const count = document.createElement('span');
      count.className = 'row-count';
      count.textContent = String(childCount);
      row.appendChild(count);
    }

    row.title = node.title || 'Untitled Folder';
  } else {
    const spacer = document.createElement('span');
    spacer.className = 'tree-chevron-spacer';
    row.appendChild(spacer);

    row.appendChild(createFaviconElement(node.url));

    const label = document.createElement('span');
    label.className = 'row-label';
    label.textContent = node.title || formatDisplayUrl(node.url) || 'Untitled';
    row.appendChild(label);

    row.title = node.title ? `${node.title}\n${node.url}` : node.url || '';
  }

  return row;
}

export function renderTree({ treeRoot, emptyState, sections, expandedSet, selectedId }) {
  treeRoot.innerHTML = '';
  treeRoot.setAttribute('role', 'tree');

  const hasAnyItems = sections.some((section) => section.length > 0);
  if (!hasAnyItems) {
    emptyState.textContent = 'No bookmarks yet.';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  const fragment = document.createDocumentFragment();

  function appendNodes(nodes, depth) {
    for (const node of nodes) {
      fragment.appendChild(createTreeRow(node, depth, expandedSet, selectedId));
      if (isFolder(node) && expandedSet.has(node.id)) {
        const children = node.children || [];
        if (children.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'tree-empty-folder';
          empty.style.paddingLeft = `${BASE_PAD_PX + (depth + 1) * INDENT_PX + 20}px`;
          empty.textContent = '(Empty)';
          fragment.appendChild(empty);
        } else {
          appendNodes(children, depth + 1);
        }
      }
    }
  }

  sections.forEach((section, idx) => {
    if (idx > 0) {
      const divider = document.createElement('div');
      divider.className = 'tree-divider';
      divider.setAttribute('role', 'separator');
      fragment.appendChild(divider);
    }
    appendNodes(section, 0);
  });

  treeRoot.appendChild(fragment);
}

export function renderSearchResults({ treeRoot, emptyState, results, query, selectedId }) {
  treeRoot.innerHTML = '';
  treeRoot.setAttribute('role', 'listbox');

  if (results.length === 0) {
    emptyState.innerHTML = `No bookmarks matching “${escapeHtml(query.trim())}”`;
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  const fragment = document.createDocumentFragment();

  for (const { node, breadcrumb } of results) {
    const row = document.createElement('div');
    row.className = `tree-row is-bookmark is-search-result${selectedId === node.id ? ' is-selected' : ''}`;
    row.setAttribute('role', 'option');
    row.dataset.id = node.id;
    row.dataset.type = 'bookmark';
    if (node.parentId !== undefined) {
      row.dataset.parentId = node.parentId;
    }

    row.appendChild(createFaviconElement(node.url));

    const textCol = document.createElement('div');
    textCol.className = 'search-result-text';

    const titleEl = document.createElement('div');
    titleEl.className = 'search-result-title';
    titleEl.innerHTML = highlightText(node.title || formatDisplayUrl(node.url), query);

    const metaEl = document.createElement('div');
    metaEl.className = 'search-result-meta';
    const displayUrl = formatDisplayUrl(node.url);
    const metaText = breadcrumb ? `${breadcrumb} · ${displayUrl}` : displayUrl;
    metaEl.innerHTML = highlightText(metaText, query);

    textCol.appendChild(titleEl);
    textCol.appendChild(metaEl);
    row.appendChild(textCol);

    row.title = node.title ? `${node.title}\n${node.url}` : node.url || '';
    fragment.appendChild(row);
  }

  treeRoot.appendChild(fragment);
}

/**
 * Updates the active selection class without rebuilding the DOM.
 */
export function updateSelectionHighlight(treeRoot, selectedId, { scroll = true } = {}) {
  const prev = treeRoot.querySelector('.tree-row.is-selected');
  if (prev) {
    prev.classList.remove('is-selected');
  }
  if (!selectedId) return null;

  const next = treeRoot.querySelector(`.tree-row[data-id="${CSS.escape(selectedId)}"]`);
  if (next) {
    next.classList.add('is-selected');
    if (scroll) {
      next.scrollIntoView({ block: 'nearest' });
    }
  }
  return next;
}
