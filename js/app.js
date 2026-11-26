import { state, loadFromBackend, createNewList } from './state.js';
import * as render from './render.js';
import * as events from './events.js';
import * as data from './data.js';
import * as utils from './utils.js';
import { isListId } from './rules.js';

async function loadListFromHash() {
  const [listId, mode, token] = window.location.hash.slice(1).split('/').filter(Boolean);
  const editToken = mode === 'edit' && /^[a-f0-9]{64}$/.test(token) ? token : null;
  if (isListId(listId)) {
    const list = await data.getList(listId, editToken);
    if (list) {
      state.currentListId = listId;
      state.editToken = list.canEdit ? editToken : null;
      loadFromBackend(list);
      return;
    }
  }
  createNewList(isListId(listId) ? listId : null);
  history.replaceState(null, '', window.location.pathname + window.location.search);
}

async function init() {
  try {
    await utils.loadConvexClient();
    await loadListFromHash();
    render.init();
    events.init();
    // Reload to discard any open editing controls when navigating to a view link.
    window.addEventListener('hashchange', () => window.location.reload());
  } catch (error) {
    console.error('[App] Failed to initialize:', error);
    utils.showToast('Failed to load list', 'error');
  }
}

document.addEventListener('DOMContentLoaded', init);
