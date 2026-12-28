/**
 * Custom viewport-clamped right-click context menu and inline modal dialogs
 * (Edit Bookmark, Rename Folder, New Folder, Confirm Delete Folder).
 */

import {
  countDescendants,
  getDirectBookmarks,
  isFolder,
  isRootProtectedFolder,
} from './logic.js';

export function createContextMenu({ menuEl, onAction }) {
  let isOpen = false;
  let currentNode = null;
  let focusedIdx = -1;

  function getItems() {
    return Array.from(menuEl.querySelectorAll('.context-item:not(:disabled)'));
  }

  function setFocusIndex(idx) {
    const items = getItems();
    items.forEach((el) => el.classList.remove('is-focused'));
    if (idx >= 0 && idx < items.length) {
      focusedIdx = idx;
      items[idx].classList.add('is-focused');
    } else {
      focusedIdx = -1;
    }
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    currentNode = null;
    focusedIdx = -1;
    menuEl.classList.add('hidden');
    menuEl.innerHTML = '';
  }

  function addItem(label, action, { danger = false, disabled = false } = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `context-item${danger ? ' is-danger' : ''}`;
    btn.setAttribute('role', 'menuitem');
    btn.textContent = label;
    btn.disabled = disabled;
    if (!disabled) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const node = currentNode;
        close();
        onAction(action, node);
      });
    }
    menuEl.appendChild(btn);
  }

  function addSeparator() {
    const sep = document.createElement('div');
    sep.className = 'context-sep';
    sep.setAttribute('role', 'separator');
    menuEl.appendChild(sep);
  }

  function open(node, x, y, { isSearching = false } = {}) {
    currentNode = node;
    menuEl.innerHTML = '';
    focusedIdx = -1;

    const folder = isFolder(node);
    const protectedRoot = isRootProtectedFolder(node);

    if (folder) {
      const directBookmarks = getDirectBookmarks(node);
      const countLabel =
        directBookmarks.length > 0 ? `Open all (${directBookmarks.length})` : 'Open all in new tabs';
      addItem(countLabel, 'open-all', { disabled: directBookmarks.length === 0 });
      addItem('New folder inside…', 'new-folder');
      if (!protectedRoot) {
        addSeparator();
        addItem('Rename…', 'rename-folder');
        addItem('Delete folder…', 'delete-folder', { danger: true });
      }
    } else {
      addItem('Open in new tab', 'open-new-tab');
      addItem('Open in new window', 'open-new-window');
      addItem('Open in Incognito window', 'open-incognito');
      addItem('Copy URL', 'copy-url');
      if (isSearching) {
        addSeparator();
        addItem('Reveal in folder', 'reveal-in-tree');
      }
      addSeparator();
      addItem('Edit…', 'edit-bookmark');
      addItem('Delete', 'delete-bookmark', { danger: true });
    }

    // Reveal offscreen first to measure exact size for viewport clamping
    menuEl.style.left = '0px';
    menuEl.style.top = '0px';
    menuEl.classList.remove('hidden');

    const rect = menuEl.getBoundingClientRect();
    const pad = 6;
    const appRect = document.getElementById('app')?.getBoundingClientRect();
    const boundsW = Math.min(window.innerWidth, appRect ? appRect.right : window.innerWidth);
    const boundsH = Math.min(window.innerHeight, appRect ? appRect.bottom : window.innerHeight);
    const clampedX = Math.max(pad, Math.min(x, boundsW - rect.width - pad));
    const clampedY = Math.max(pad, Math.min(y, boundsH - rect.height - pad));

    menuEl.style.left = `${clampedX}px`;
    menuEl.style.top = `${clampedY}px`;
    isOpen = true;
  }

  function handleKeydown(e) {
    const items = getItems();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = focusedIdx < items.length - 1 ? focusedIdx + 1 : 0;
      setFocusIndex(next);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = focusedIdx > 0 ? focusedIdx - 1 : items.length - 1;
      setFocusIndex(prev);
      return;
    }
    if (e.key === 'Enter' && focusedIdx >= 0 && items[focusedIdx]) {
      e.preventDefault();
      items[focusedIdx].click();
    }
  }

  document.addEventListener('mousedown', (e) => {
    if (isOpen && !menuEl.contains(e.target)) {
      close();
    }
  });
  window.addEventListener('blur', close);

  return {
    open,
    close,
    isOpen: () => isOpen,
    handleKeydown,
  };
}

export function createModal({
  backdropEl,
  titleEl,
  formEl,
  fieldsEl,
  messageEl,
  cancelBtn,
  confirmBtn,
}) {
  let activeSubmitHandler = null;
  let openerEl = null;

  function close() {
    backdropEl.classList.add('hidden');
    fieldsEl.innerHTML = '';
    messageEl.textContent = '';
    messageEl.classList.add('hidden');
    activeSubmitHandler = null;
    if (openerEl && typeof openerEl.focus === 'function') {
      openerEl.focus();
    }
    openerEl = null;
  }

  function normalizeUrl(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return trimmed;
    }
    return `https://${trimmed}`;
  }

  function openDialog({ title, fields = [], message = '', confirmLabel = 'Save', danger = false, onSubmit }) {
    openerEl = document.activeElement;
    titleEl.textContent = title;
    fieldsEl.innerHTML = '';

    for (const field of fields) {
      const group = document.createElement('div');
      group.className = 'field-group';

      const label = document.createElement('label');
      label.className = 'field-label';
      label.htmlFor = `modal-field-${field.name}`;
      label.textContent = field.label;

      const input = document.createElement('input');
      input.className = 'field-input';
      input.id = `modal-field-${field.name}`;
      input.name = field.name;
      input.type = field.type || 'text';
      input.value = field.value || '';
      input.placeholder = field.placeholder || '';
      input.required = Boolean(field.required);
      input.autocomplete = 'off';

      group.appendChild(label);
      group.appendChild(input);
      fieldsEl.appendChild(group);
    }

    if (message) {
      messageEl.textContent = message;
      messageEl.classList.remove('hidden');
    } else {
      messageEl.textContent = '';
      messageEl.classList.add('hidden');
    }

    confirmBtn.textContent = confirmLabel;
    confirmBtn.className = danger ? 'btn-danger' : 'btn-primary';
    activeSubmitHandler = onSubmit;
    backdropEl.classList.remove('hidden');

    const firstInput = fieldsEl.querySelector('input');
    if (firstInput) {
      firstInput.focus();
      firstInput.select();
    } else {
      confirmBtn.focus();
    }
  }

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeSubmitHandler) return;
    const formData = new FormData(formEl);
    const values = Object.fromEntries(formData.entries());
    const handler = activeSubmitHandler;
    close();
    await handler(values);
  });

  cancelBtn.addEventListener('click', close);
  backdropEl.addEventListener('mousedown', (e) => {
    if (e.target === backdropEl) {
      close();
    }
  });

  return {
    isOpen: () => !backdropEl.classList.contains('hidden'),
    close,
    openEditBookmark(node, onSave) {
      openDialog({
        title: 'Edit Bookmark',
        fields: [
          { name: 'title', label: 'Name', value: node.title || '', placeholder: 'Bookmark name' },
          { name: 'url', label: 'URL', value: node.url || '', placeholder: 'https://example.com', required: true },
        ],
        confirmLabel: 'Save',
        onSubmit: async ({ title, url }) => {
          const normalized = normalizeUrl(url);
          if (!normalized) return;
          await onSave({ title: title.trim(), url: normalized });
        },
      });
    },
    openRenameFolder(node, onSave) {
      openDialog({
        title: 'Rename Folder',
        fields: [
          { name: 'title', label: 'Folder name', value: node.title || '', placeholder: 'Folder name', required: true },
        ],
        confirmLabel: 'Save',
        onSubmit: async ({ title }) => {
          const trimmed = title.trim();
          if (!trimmed) return;
          await onSave(trimmed);
        },
      });
    },
    openNewFolder(parentNode, onCreate) {
      openDialog({
        title: `New Folder in “${parentNode.title || 'Folder'}”`,
        fields: [
          { name: 'title', label: 'Folder name', value: '', placeholder: 'New folder', required: true },
        ],
        confirmLabel: 'Create',
        onSubmit: async ({ title }) => {
          const trimmed = title.trim();
          if (!trimmed) return;
          await onCreate(trimmed);
        },
      });
    },
    openConfirmDeleteFolder(node, onConfirm) {
      const count = countDescendants(node);
      const itemText = count === 1 ? '1 item' : `${count} items`;
      openDialog({
        title: 'Delete Folder?',
        message:
          count > 0
            ? `“${node.title || 'Untitled Folder'}” contains ${itemText}. Deleting it will permanently remove everything inside.`
            : `Delete the empty folder “${node.title || 'Untitled Folder'}”?`,
        confirmLabel: 'Delete',
        danger: true,
        onSubmit: async () => {
          await onConfirm();
        },
      });
    },
  };
}
