import { useSyncExternalStore } from 'react';
import { browserStorage, CART_STORAGE_KEY } from './storage';
import { createCartStore } from './store';

export const cartStore = createCartStore(browserStorage());

// Fires only for changes made by other tabs. The key is null when storage was cleared.
window.addEventListener('storage', (event) => {
  if (event.key === CART_STORAGE_KEY || event.key === null) cartStore.syncFromStorage();
});

export const useCart = () => useSyncExternalStore(cartStore.subscribe, cartStore.getSnapshot);
