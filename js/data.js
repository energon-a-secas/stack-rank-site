// ── Data layer ───────────────────────────────────────────────
// Convex client communication

import { state } from './state.js';

export function getConvexClient() {
  return state.convex;
}

export async function getList(listId, editToken) {
  const client = getConvexClient();
  if (!client) throw new Error('Convex client is unavailable');
  return await client.query('lists:getList', editToken ? { listId, editToken } : { listId });
}

export async function createList(listId, listData) {
  try {
    const client = getConvexClient();
    if (!client) throw new Error('Convex client is unavailable');

    // Call Convex function by name (browser-compatible)
    return await client.mutation('lists:createList', {
      listId,
      editToken: listData.editToken,
      title: listData.title,
      items: listData.items
    });
  } catch (error) {
    console.error('Failed to create list:', error);
    throw error;
  }
}

export async function updateList(listId, updates) {
  try {
    const client = getConvexClient();
    if (!client) throw new Error('Convex client is unavailable');

    // Call Convex function by name (browser-compatible)
    await client.mutation('lists:updateList', {
      listId,
      ...updates
    });
  } catch (error) {
    console.error('Failed to update list:', error);
    throw error;
  }
}
