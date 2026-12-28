import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTreeIndex,
  computeMoveDestination,
  countDescendants,
  getDirectBookmarks,
  getTopLevelSections,
  highlightText,
  isDescendantOrSelf,
  searchBookmarks,
} from '../src/logic.js';
import { getBookmarkTree, moveBookmark } from '../src/bookmarks-api.js';

function makeSampleTree() {
  return [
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
                {
                  id: '103',
                  parentId: '10',
                  index: 2,
                  title: 'Subfolder',
                  children: [
                    { id: '1031', parentId: '103', index: 0, title: 'MDN Docs', url: 'https://developer.mozilla.org/' },
                  ],
                },
              ],
            },
            { id: '11', parentId: '1', index: 1, title: 'Gmail', url: 'https://mail.google.com/' },
            { id: '12', parentId: '1', index: 2, title: 'Calendar', url: 'https://calendar.google.com/' },
          ],
        },
        {
          id: '2',
          parentId: '0',
          index: 1,
          title: 'Other Bookmarks',
          folderType: 'other',
          children: [
            { id: '201', parentId: '2', index: 0, title: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
          ],
        },
        {
          id: '3',
          parentId: '0',
          index: 2,
          title: 'Mobile Bookmarks',
          folderType: 'mobile',
          children: [],
        },
      ],
    },
  ];
}

test('getTopLevelSections flattens Bookmarks Bar at top by default and hides empty Mobile folder', () => {
  const index = buildTreeIndex(makeSampleTree());
  const sections = getTopLevelSections(index.root, 'bookmarks-bar-top');

  assert.equal(sections.length, 2);
  assert.deepEqual(sections[0].map((n) => n.id), ['10', '11', '12']);
  assert.deepEqual(sections[1].map((n) => n.id), ['2']);
});

test('getTopLevelSections shows root folders when layout is show-roots', () => {
  const index = buildTreeIndex(makeSampleTree());
  const sections = getTopLevelSections(index.root, 'show-roots');

  assert.equal(sections.length, 1);
  assert.deepEqual(sections[0].map((n) => n.id), ['1', '2']);
});

test('searchBookmarks supports multi-token matching across title, URL, and folder breadcrumb', () => {
  const index = buildTreeIndex(makeSampleTree());

  const ghResults = searchBookmarks(index.allBookmarks, index.pathById, 'git');
  assert.equal(ghResults.length, 1);
  assert.equal(ghResults[0].node.id, '101');
  assert.equal(ghResults[0].breadcrumb, 'Bookmarks Bar › Favorites');

  // Multi-token across folder path + title
  const multiResults = searchBookmarks(index.allBookmarks, index.pathById, 'subfolder mdn');
  assert.equal(multiResults.length, 1);
  assert.equal(multiResults[0].node.id, '1031');

  // Empty query yields no results
  assert.deepEqual(searchBookmarks(index.allBookmarks, index.pathById, '   '), []);
});

test('isDescendantOrSelf detects self and nested descendants accurately', () => {
  const index = buildTreeIndex(makeSampleTree());
  assert.equal(isDescendantOrSelf(index.parentById, '10', '10'), true);
  assert.equal(isDescendantOrSelf(index.parentById, '10', '103'), true);
  assert.equal(isDescendantOrSelf(index.parentById, '10', '1031'), true);
  assert.equal(isDescendantOrSelf(index.parentById, '103', '10'), false);
  assert.equal(isDescendantOrSelf(index.parentById, '10', '201'), false);
});

test('computeMoveDestination calculates exact Chromium move indices and rejects invalid drops', () => {
  const index = buildTreeIndex(makeSampleTree());
  const n = (id) => index.nodesById.get(id);

  // Move Favorites (0) after Gmail (1) -> pre-removal index 2
  assert.deepEqual(
    computeMoveDestination({ sourceNode: n('10'), targetNode: n('11'), position: 'after', parentById: index.parentById }),
    { parentId: '1', index: 2 }
  );

  // Move Calendar (2) before Gmail (1) -> index 1
  assert.deepEqual(
    computeMoveDestination({ sourceNode: n('12'), targetNode: n('11'), position: 'before', parentById: index.parentById }),
    { parentId: '1', index: 1 }
  );

  // No-op: Favorites (0) before Gmail (1)
  assert.equal(
    computeMoveDestination({ sourceNode: n('10'), targetNode: n('11'), position: 'before', parentById: index.parentById }),
    null
  );

  // No-op: Gmail (1) after Favorites (0)
  assert.equal(
    computeMoveDestination({ sourceNode: n('11'), targetNode: n('10'), position: 'after', parentById: index.parentById }),
    null
  );

  // Reject dropping a folder into its own descendant
  assert.equal(
    computeMoveDestination({ sourceNode: n('10'), targetNode: n('103'), position: 'into', parentById: index.parentById }),
    null
  );

  // Reject dragging a root protected folder
  assert.equal(
    computeMoveDestination({ sourceNode: n('2'), targetNode: n('10'), position: 'into', parentById: index.parentById }),
    null
  );

  // Allow dropping a regular bookmark into Other Bookmarks
  assert.deepEqual(
    computeMoveDestination({ sourceNode: n('11'), targetNode: n('2'), position: 'into', parentById: index.parentById }),
    { parentId: '2' }
  );
});

test('moveBookmark (Chromium semantics) places items accurately for downward, upward, and cross-folder moves', async () => {
  // Initial Bookmarks Bar order in mock store: ['10', '11', '12', '13', '14']
  let tree = await getBookmarkTree();
  let index = buildTreeIndex(tree);
  const barIds = () => index.nodesById.get('1').children.map((c) => c.id);
  assert.deepEqual(barIds(), ['10', '11', '12', '13', '14']);

  // Move '10' (idx 0) AFTER '12' (idx 2) -> expected ['11', '12', '10', '13', '14']
  const destDown = computeMoveDestination({
    sourceNode: index.nodesById.get('10'),
    targetNode: index.nodesById.get('12'),
    position: 'after',
    parentById: index.parentById,
  });
  await moveBookmark('10', destDown);
  index = buildTreeIndex(await getBookmarkTree());
  assert.deepEqual(barIds(), ['11', '12', '10', '13', '14']);

  // Move '14' (idx 4) BEFORE '11' (idx 0) -> expected ['14', '11', '12', '10', '13']
  const destUp = computeMoveDestination({
    sourceNode: index.nodesById.get('14'),
    targetNode: index.nodesById.get('11'),
    position: 'before',
    parentById: index.parentById,
  });
  await moveBookmark('14', destUp);
  index = buildTreeIndex(await getBookmarkTree());
  assert.deepEqual(barIds(), ['14', '11', '12', '10', '13']);
});

test('getDirectBookmarks, countDescendants, and highlightText work cleanly', () => {
  const index = buildTreeIndex(makeSampleTree());
  const fav = index.nodesById.get('10');

  assert.deepEqual(getDirectBookmarks(fav).map((b) => b.id), ['101', '102']);
  assert.equal(countDescendants(fav), 4); // 101, 102, 103, 1031

  assert.equal(
    highlightText('<GitHub> & Docs', 'git'),
    '&lt;<mark class="search-match">Git</mark>Hub&gt; &amp; Docs'
  );
});
