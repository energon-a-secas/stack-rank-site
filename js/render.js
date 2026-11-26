// ── DOM rendering ────────────────────────────────────────────
// All functions that create or update DOM elements.

import { state, persistList } from './state.js';
import { escHtml, formatTimestamp, safeColor, showToast } from './utils.js';
import { LIMITS } from './rules.js';

let sortableInstance = null;

function hexToRgba(hex, alpha = 1) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function init() {
  renderList();
  setupDragAndDrop();
}

export function renderList() {
  const titleEl = document.getElementById('listTitle');
  const itemListEl = document.getElementById('itemList');
  const emptyStateEl = document.getElementById('emptyState');

  titleEl.textContent = state.list.title;
  titleEl.contentEditable = String(state.canEdit);
  document.getElementById('main').classList.toggle('read-only', !state.canEdit);
  for (const id of ['addItemBtn', 'addFirstItemBtn', 'templateBtn', 'importBtn', 'resetRanksBtn']) {
    document.getElementById(id).disabled = !state.canEdit;
  }

  if (state.list.items.length === 0) {
    itemListEl.classList.add('hidden');
    emptyStateEl.classList.remove('hidden');
    removeCompletedSection();
    return;
  }

  const activeItems = state.list.items.filter(i => !i.completedAt);
  const completedItems = state.list.items.filter(i => i.completedAt);

  if (activeItems.length === 0 && completedItems.length > 0) {
    itemListEl.classList.add('hidden');
    emptyStateEl.classList.remove('hidden');
  } else {
    itemListEl.classList.remove('hidden');
    emptyStateEl.classList.add('hidden');
  }

  itemListEl.innerHTML = activeItems.map((item, index) => renderItemCard(item, index)).join('');
  renderCompletedSection(completedItems);
  updateEventListeners();
}

function renderItemCard(item, index) {
  const prevIndex = item.prevIndex ?? index;
  const rankChange = prevIndex - index;
  const rankDelta = rankChange > 0
    ? `<span class="rank-delta rank-up" title="Up ${rankChange} from last order">▲${rankChange}</span>`
    : rankChange < 0
    ? `<span class="rank-delta rank-down" title="Down ${Math.abs(rankChange)} from last order">▼${Math.abs(rankChange)}</span>`
    : '';

  const isBlocked = !!item.blockedMessage;
  const blockedClass = isBlocked ? ' item-card--blocked' : '';
  // Lives inside .item-body, aligned with the title. As a full-width row above
  // the grid it pushed the rank numeral down and made blocked cards taller than
  // their neighbours, which is exactly the alignment a ranked list depends on.
  const blockedNote = isBlocked
    ? `<div class="blocked-note"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8 0-1.85.63-3.55 1.69-4.9L16.9 18.31C15.55 19.37 13.85 20 12 20zm6.31-3.1L7.1 5.69C8.45 4.63 10.15 4 12 4c4.42 0 8 3.58 8 8 0 1.85-.63 3.55-1.69 4.9z"/></svg><span>${escHtml(item.blockedMessage)}</span></div>`
    : '';

  const priorityClass = (item.priority || 'P3').toLowerCase();

  // Every value below comes from the Convex row (or an imported backup), which
  // anyone holding the link can write, so each one is escaped where it lands.
  // The color is also reduced to a hex color first: a style attribute is not a
  // place where escaping alone makes a value safe.
  const id = escHtml(item.id);

  return `
    <div class="item-card${blockedClass}" data-id="${id}" data-index="${index}" style="--item-color: ${escHtml(safeColor(item.color))};">
      <span class="drag-grip" title="Drag to reorder" aria-hidden="true">
        <svg viewBox="0 0 10 16" fill="currentColor">
          <circle cx="2.5" cy="2.5" r="1.5"/><circle cx="7.5" cy="2.5" r="1.5"/>
          <circle cx="2.5" cy="8" r="1.5"/><circle cx="7.5" cy="8" r="1.5"/>
          <circle cx="2.5" cy="13.5" r="1.5"/><circle cx="7.5" cy="13.5" r="1.5"/>
        </svg>
      </span>
      <div class="rank-block">
        <span class="rank-num">${String(index + 1).padStart(2, '0')}</span>
      </div>
      <div class="item-body">
        <h3 class="item-text">${escHtml(item.text)}</h3>
        <div class="item-meta">
          <span class="item-priority ${escHtml(priorityClass)}">${escHtml(item.priority)}</span>
          ${rankDelta}
          ${item.tags.map(tag => `<span class="tag">${escHtml(tag)}</span>`).join('')}
        </div>
        ${blockedNote}
        ${item.notes ? `<div class="item-notes">${escHtml(item.notes)}</div>` : ''}
      </div>
      <div class="item-trail">
        <div class="item-actions-wrapper">
          <button class="item-kebab-btn" title="Actions" data-id="${id}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2"/>
              <circle cx="12" cy="12" r="2"/>
              <circle cx="12" cy="19" r="2"/>
            </svg>
          </button>
          <div class="item-actions-dropdown">
            <button class="action-dropdown-item complete-item-btn" data-id="${id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
              </svg>
              <span>Complete</span>
            </button>
            <button class="action-dropdown-item block-item-btn" data-id="${id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8 0-1.85.63-3.55 1.69-4.9L16.9 18.31C15.55 19.37 13.85 20 12 20zm6.31-3.1L7.1 5.69C8.45 4.63 10.15 4 12 4c4.42 0 8 3.58 8 8 0 1.85-.63 3.55-1.69 4.9z"/>
              </svg>
              <span>${isBlocked ? 'Unblock' : 'Block'}</span>
            </button>
            <button class="action-dropdown-item edit-item-btn" data-id="${id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
              </svg>
              <span>Edit</span>
            </button>
            <div class="action-dropdown-divider"></div>
            <button class="action-dropdown-item action-dropdown-item--danger delete-item-btn" data-id="${id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
              </svg>
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function removeCompletedSection() {
  const existing = document.getElementById('completedSection');
  if (existing) existing.remove();
}

function renderCompletedSection(completedItems) {
  removeCompletedSection();
  if (completedItems.length === 0) return;

  const container = document.querySelector('.container');
  const section = document.createElement('div');
  section.id = 'completedSection';
  section.className = 'completed-section';

  const isCollapsed = state._completedCollapsed !== false;

  section.innerHTML = `
    <button class="completed-toggle" id="completedToggle">
      <svg class="completed-chevron ${isCollapsed ? '' : 'open'}" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6-6-6z"/>
      </svg>
      <span>Completed</span>
      <span class="completed-count">${completedItems.length}</span>
    </button>
    <div class="completed-list ${isCollapsed ? 'collapsed' : ''}">
      ${completedItems.map(item => `
        <div class="completed-card" data-id="${escHtml(item.id)}" style="--card-color: ${escHtml(safeColor(item.color))};">
          <div class="completed-left">
            <button class="uncomplete-item-btn" title="Restore" data-id="${escHtml(item.id)}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
              </svg>
            </button>
            <span class="completed-dot"></span>
            <span class="completed-text">${escHtml(item.text)}</span>
          </div>
          <div class="completed-right">
            <span class="completed-time">${escHtml(formatTimestamp(item.completedAt))}</span>
            <button class="delete-item-btn" title="Delete" data-id="${escHtml(item.id)}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
              </svg>
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  const emptyState = document.getElementById('emptyState');
  container.insertBefore(section, emptyState.nextSibling);

  document.getElementById('completedToggle').addEventListener('click', () => {
    const list = section.querySelector('.completed-list');
    const chevron = section.querySelector('.completed-chevron');
    list.classList.toggle('collapsed');
    chevron.classList.toggle('open');
    state._completedCollapsed = list.classList.contains('collapsed');
  });

  section.querySelectorAll('.uncomplete-item-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      // Restoring skips the 10-item add limit, so it is the one way the page
      // could reach the backend's cap on items that are not completed.
      if (state.list.items.filter(i => !i.completedAt).length >= LIMITS.activeItems) {
        showToast(`A list holds at most ${LIMITS.activeItems} items that are not completed`);
        return;
      }
      const { toggleComplete } = await import('./state.js');
      toggleComplete(btn.dataset.id);
      renderList();
      saveToBackend();
    });
  });

  section.querySelectorAll('.delete-item-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Delete this item?')) {
        const { deleteItem } = await import('./state.js');
        deleteItem(btn.dataset.id);
        renderList();
        saveToBackend();
      }
    });
  });
}

export function renderUrlDisplay() {
  const urlDisplayEl = document.getElementById('urlDisplay');
  const shareUrlEl = document.getElementById('shareUrl');

  const url = `${window.location.origin}/#/${state.currentListId}/`;
  shareUrlEl.value = url;
  document.getElementById('editLinkLabel').hidden = !state.canEdit;
  document.getElementById('editUrl').value = state.canEdit
    ? `${url}edit/${state.editToken}/`
    : '';
  urlDisplayEl.style.display = 'block';
}

export function openItemModal(item = null) {
  const modal = document.getElementById('itemModal');
  const title = document.getElementById('modalTitle');
  const form = document.getElementById('itemForm');

  title.textContent = item ? 'Edit Item' : 'Add Item';
  form.reset();

  if (item) {
    document.getElementById('itemText').value = item.text;
    document.getElementById('itemPriority').value = item.priority;
    document.getElementById('itemTags').value = item.tags.join(', ');
    document.getElementById('itemNotes').value = item.notes || '';

    // Matched by comparison, not by building a selector from the stored value,
    // which a quote in it would break.
    const colorOption = [...document.querySelectorAll('.color-option')]
      .find(btn => btn.dataset.color === item.color);
    if (colorOption) {
      document.querySelectorAll('.color-option').forEach(btn => btn.classList.remove('active'));
      colorOption.classList.add('active');
    }
  }

  state.editingItem = item;
  modal.classList.add('open');
}

export function closeItemModal() {
  const modal = document.getElementById('itemModal');
  modal.classList.remove('open');
  state.editingItem = null;
}

export function openBlockModal(itemId) {
  const modal = document.getElementById('blockModal');
  document.getElementById('blockMessage').value = '';
  modal.dataset.itemId = itemId;
  modal.classList.add('open');
  document.getElementById('blockMessage').focus();
}

export function closeBlockModal() {
  const modal = document.getElementById('blockModal');
  modal.classList.remove('open');
  delete modal.dataset.itemId;
}

export function openTemplateModal() {
  const modal = document.getElementById('templateModal');
  modal.classList.add('open');
}

export function closeTemplateModal() {
  const modal = document.getElementById('templateModal');
  modal.classList.remove('open');
}

export function getSelectedColor() {
  const activeColor = document.querySelector('.color-option.active');
  return activeColor ? activeColor.dataset.color : '#f97316';
}

function setupDragAndDrop() {
  const itemListEl = document.getElementById('itemList');

  if (sortableInstance) {
    sortableInstance.destroy();
  }

  if (!state.canEdit) return;

  sortableInstance = new Sortable(itemListEl, {
    animation: 200,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    ghostClass: 'dragging',
    filter: 'button, .item-kebab-btn, .item-actions-dropdown, .action-dropdown-item',
    preventOnFilter: false,
    onEnd: async function(evt) {
      const { oldIndex, newIndex } = evt;
      if (oldIndex !== newIndex) {
        const { reorderItems } = await import('./state.js');
        const activeItems = state.list.items.filter(i => !i.completedAt);
        const movedItemId = activeItems[oldIndex].id;
        const fullOldIndex = state.list.items.findIndex(i => i.id === movedItemId);
        const targetItemId = activeItems[newIndex].id;
        const fullNewIndex = state.list.items.findIndex(i => i.id === targetItemId);
        reorderItems(fullOldIndex, fullNewIndex);
        const movedItem = state.list.items.find(item => item.id === movedItemId);
        if (movedItem) {
          movedItem.prevIndex = oldIndex;
        }
        renderList();
        saveToBackend();
      }
    }
  });
}

function closeAllDropdowns() {
  document.querySelectorAll('.item-actions-wrapper.open').forEach(w => {
    w.classList.remove('open');
    const card = w.closest('.item-card');
    if (card) card.style.zIndex = '';
  });
}

if (!window._dropdownListenerAdded) {
  document.addEventListener('click', () => closeAllDropdowns());
  window._dropdownListenerAdded = true;
}

function updateEventListeners() {
  document.querySelectorAll('.item-kebab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wrapper = btn.closest('.item-actions-wrapper');
      const wasOpen = wrapper.classList.contains('open');
      closeAllDropdowns();
      if (!wasOpen) {
        wrapper.classList.add('open');
        const card = wrapper.closest('.item-card');
        if (card) card.style.zIndex = '50';
      }
    });
  });

  document.querySelectorAll('.edit-item-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAllDropdowns();
      const itemId = btn.dataset.id;
      const item = state.list.items.find(i => i.id === itemId);
      if (item) {
        openItemModal(item);
      }
    });
  });

  document.querySelectorAll('.delete-item-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeAllDropdowns();
      const itemId = btn.dataset.id;
      if (confirm('Delete this item?')) {
        const { deleteItem } = await import('./state.js');
        deleteItem(itemId);
        renderList();
        saveToBackend();
      }
    });
  });

  document.querySelectorAll('.complete-item-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeAllDropdowns();
      const { toggleComplete } = await import('./state.js');
      toggleComplete(btn.dataset.id);
      renderList();
      saveToBackend();
    });
  });

  document.querySelectorAll('.block-item-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeAllDropdowns();
      const itemId = btn.dataset.id;
      const item = state.list.items.find(i => i.id === itemId);
      if (item && item.blockedMessage) {
        const { toggleBlocked } = await import('./state.js');
        toggleBlocked(itemId);
        renderList();
        saveToBackend();
      } else {
        openBlockModal(itemId);
      }
    });
  });
}

async function saveToBackend() {
  if (!state.canEdit) return;
  const data = await import('./data.js');
  const result = await persistList(data);

  // The id goes in the URL the moment the row exists, and not before: a hash
  // pointing at nothing is a share link that resolves to an empty list.
  // `replaceState` rather than `location.hash`, so a bare visit followed by Back
  // leaves the page instead of stepping through a hash the visitor never chose.
  if (result.created && !window.location.hash) {
    history.replaceState(null, '', `#/${state.currentListId}/edit/${state.editToken}/`);
  }
}

export { saveToBackend };
