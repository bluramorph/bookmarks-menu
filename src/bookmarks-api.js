/**
 * Thin wrapper around Chrome/Brave extension APIs (bookmarks, tabs, windows, commands, favicon).
 * Includes a realistic in-memory mock dataset ONLY when chrome.bookmarks is unavailable
 * (e.g., when previewing popup.html in a regular browser tab during development).
 */

export function isExtensionRuntime() {
  return typeof chrome !== 'undefined' && Boolean(chrome.bookmarks?.getTree);
}

// ---------- Mock Store (dev preview fallback only) ----------

let mockNextId = 200;
let mockTree = [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        parentId: '0',
        index: 0,
        title: 'Bookmarks Bar',
        folderType: 'bookmarks-bar',
        children: [
          {
            id: '10',
            parentId: '1',
            index: 0,
            title: 'Favorites',
            children: [
              { id: '101', parentId: '10', index: 0, title: 'GitHub', url: 'https://github.com/' },
              { id: '102', parentId: '10', index: 1, title: 'Hacker News', url: 'https://news.ycombinator.com/' },
              { id: '103', parentId: '10', index: 2, title: 'MDN Web Docs', url: 'https://developer.mozilla.org/' },
              {
                id: '104',
                parentId: '10',
                index: 3,
                title: 'Design Inspiration',
                children: [
                  { id: '1041', parentId: '104', index: 0, title: 'Linear', url: 'https://linear.app/' },
                  { id: '1042', parentId: '104', index: 1, title: 'Stripe Docs', url: 'https://docs.stripe.com/' },
                ],
              },
            ],
          },
          {
            id: '11',
            parentId: '1',
            index: 1,
            title: 'Money',
            children: [
              { id: '111', parentId: '11', index: 0, title: 'Vanguard', url: 'https://investor.vanguard.com/' },
              { id: '112', parentId: '11', index: 1, title: 'Monarch Money', url: 'https://app.monarchmoney.com/' },
            ],
          },
          {
            id: '12',
            parentId: '1',
            index: 2,
            title: 'Scripts',
            children: [
              { id: '121', parentId: '12', index: 0, title: 'Chrome Extensions API Reference', url: 'https://developer.chrome.com/docs/extensions/reference/api' },
              { id: '122', parentId: '12', index: 1, title: 'Node.js Test Runner Docs', url: 'https://nodejs.org/api/test.html' },
            ],
          },
          { id: '13', parentId: '1', index: 3, title: 'Gmail', url: 'https://mail.google.com/' },
          { id: '14', parentId: '1', index: 4, title: 'Google Calendar', url: 'https://calendar.google.com/' },
        ],
      },
      {
        id: '2',
        parentId: '0',
        index: 1,
        title: 'Other Bookmarks',
        folderType: 'other',
        children: [
          { id: '201', parentId: '2', index: 0, title: 'Brave Release Notes', url: 'https://brave.com/latest/' },
          { id: '202', parentId: '2', index: 1, title: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
          {
            id: '203',
            parentId: '2',
            index: 2,
            title: 'Reading List',
            children: [
              { id: '2031', parentId: '203', index: 0, title: 'Local-First Software', url: 'https://www.inkandswitch.com/local-first/' },
            ],
          },
        ],
      },
    ],
  },
];

function cloneTree(node) {
  return JSON.parse(JSON.stringify(node));
}

function findNodeAndParent(node, id, parent = null) {
  if (node.id === id) return { node, parent };
  if (node.children) {
    for (const child of node.children) {
      const found = findNodeAndParent(child, id, node);
      if (found) return found;
    }
  }
  return null;
}

function reindexChildren(folder) {
  if (!folder?.children) return;
  folder.children.forEach((child, idx) => {
    child.index = idx;
    child.parentId = folder.id;
  });
}

// ---------- Public Bookmarks API ----------

export async function getBookmarkTree() {
  if (isExtensionRuntime()) {
    return chrome.bookmarks.getTree();
  }
  return cloneTree(mockTree);
}

export async function createBookmark({ parentId, title, url, index }) {
  if (isExtensionRuntime()) {
    const payload = { parentId, title };
    if (url !== undefined) payload.url = url;
    if (typeof index === 'number') payload.index = index;
    return chrome.bookmarks.create(payload);
  }
  const found = findNodeAndParent(mockTree[0], parentId);
  if (!found || !found.node.children) throw new Error('Parent folder not found');
  const item = {
    id: String(++mockNextId),
    parentId,
    title: title || '',
    ...(url !== undefined ? { url } : { children: [] }),
  };
  const insertAt = typeof index === 'number' ? Math.max(0, Math.min(index, found.node.children.length)) : found.node.children.length;
  found.node.children.splice(insertAt, 0, item);
  reindexChildren(found.node);
  return cloneTree(item);
}

export async function updateBookmark(id, changes) {
  if (isExtensionRuntime()) {
    return chrome.bookmarks.update(id, changes);
  }
  const found = findNodeAndParent(mockTree[0], id);
  if (!found) throw new Error('Bookmark not found');
  if (changes.title !== undefined) found.node.title = changes.title;
  if (changes.url !== undefined && typeof found.node.url === 'string') {
    found.node.url = changes.url;
  }
  return cloneTree(found.node);
}

export async function moveBookmark(id, destination) {
  if (isExtensionRuntime()) {
    return chrome.bookmarks.move(id, destination);
  }
  const found = findNodeAndParent(mockTree[0], id);
  const targetParentFound = findNodeAndParent(mockTree[0], destination.parentId);
  if (!found || !found.parent || !targetParentFound || !targetParentFound.node.children) {
    throw new Error('Move target not found');
  }
  const oldParent = found.parent;
  const newParent = targetParentFound.node;
  const oldIndex = oldParent.children.findIndex((c) => c.id === id);
  let targetIndex = typeof destination.index === 'number' ? destination.index : newParent.children.length;

  // Match Chromium's BookmarkModel::Move index adjustment for same-parent downward moves
  if (oldParent.id === newParent.id && oldIndex < targetIndex) {
    targetIndex -= 1;
  }

  const [removed] = oldParent.children.splice(oldIndex, 1);
  const clamped = Math.max(0, Math.min(targetIndex, newParent.children.length));
  newParent.children.splice(clamped, 0, removed);
  reindexChildren(oldParent);
  if (oldParent.id !== newParent.id) {
    reindexChildren(newParent);
  }
  return cloneTree(removed);
}

export async function removeBookmark(id, isTree = false) {
  if (isExtensionRuntime()) {
    if (isTree) {
      return chrome.bookmarks.removeTree(id);
    }
    return chrome.bookmarks.remove(id);
  }
  const found = findNodeAndParent(mockTree[0], id);
  if (!found || !found.parent) return;
  found.parent.children = found.parent.children.filter((c) => c.id !== id);
  reindexChildren(found.parent);
}

export function onBookmarksChanged(callback) {
  if (!isExtensionRuntime()) return () => {};
  const events = [
    chrome.bookmarks.onCreated,
    chrome.bookmarks.onRemoved,
    chrome.bookmarks.onChanged,
    chrome.bookmarks.onMoved,
    chrome.bookmarks.onChildrenReordered,
    chrome.bookmarks.onImportEnded,
  ].filter(Boolean);

  for (const evt of events) {
    evt.addListener(callback);
  }
  return () => {
    for (const evt of events) {
      evt.removeListener(callback);
    }
  };
}

// ---------- Tabs, Windows, Commands, Favicon Helpers ----------

export function getFaviconUrl(pageUrl) {
  if (!pageUrl) return '';
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    try {
      const url = new URL(chrome.runtime.getURL('/_favicon/'));
      url.searchParams.set('pageUrl', pageUrl);
      url.searchParams.set('size', '32');
      return url.toString();
    } catch {
      return '';
    }
  }
  return '';
}

export async function openBookmarkUrl(url, mode = 'current-tab') {
  if (!url) return;

  if (!isExtensionRuntime()) {
    window.open(url, '_blank', 'noopener');
    return;
  }

  switch (mode) {
    case 'current-tab': {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id !== undefined) {
        await chrome.tabs.update(activeTab.id, { url });
      } else {
        await chrome.tabs.create({ url, active: true });
      }
      break;
    }
    case 'new-tab': {
      await chrome.tabs.create({ url, active: true });
      break;
    }
    case 'background-tab': {
      await chrome.tabs.create({ url, active: false });
      break;
    }
    case 'new-window': {
      await chrome.windows.create({ url });
      break;
    }
    case 'incognito': {
      await chrome.windows.create({ url, incognito: true });
      break;
    }
    default: {
      await chrome.tabs.create({ url, active: true });
    }
  }
}

export async function openMultipleUrls(urls) {
  if (!urls || urls.length === 0) return;
  if (!isExtensionRuntime()) {
    urls.forEach((u) => window.open(u, '_blank', 'noopener'));
    return;
  }
  for (let i = 0; i < urls.length; i++) {
    await chrome.tabs.create({ url: urls[i], active: i === 0 });
  }
}

export async function openBrowserPage(url) {
  if (!isExtensionRuntime()) {
    return;
  }
  await chrome.tabs.create({ url, active: true });
  window.close();
}

export async function getAssignedShortcut() {
  if (typeof chrome === 'undefined' || !chrome.commands?.getAll) {
    return 'Option+B (Alt+B)';
  }
  try {
    const commands = await chrome.commands.getAll();
    const actionCmd = commands.find((c) => c.name === '_execute_action');
    return actionCmd?.shortcut || 'Not set';
  } catch {
    return 'Alt+B';
  }
}
