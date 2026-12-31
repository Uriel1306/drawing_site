import type { StorageLike } from '../../cart/storage';

const KEY = 'shira.adminSidebar';

export function loadCollapsed(storage: StorageLike | null): boolean {
  try {
    return storage?.getItem(KEY) === 'collapsed';
  } catch {
    return false;
  }
}

export function saveCollapsed(storage: StorageLike | null, collapsed: boolean): void {
  try {
    storage?.setItem(KEY, collapsed ? 'collapsed' : 'open');
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
}
