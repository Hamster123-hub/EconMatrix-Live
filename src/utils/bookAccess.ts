// Book Access Control, DRM, and Purchase State Utilities

export interface BookPurchaseRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  amountLKR: number;
  paymentMethod: string;
  accessCode: string;
  invoiceNumber?: string;
  purchasedAt: string;
  status: 'PAID_CONFIRMED' | 'PENDING' | 'CANCELLED';
  flipHtml5Url?: string;
}

const STORAGE_PREFIX = 'econ_book_access_';

/**
 * Check if the given book ID has active unlocked access on this device
 */
export function isBookPurchased(bookId: string): boolean {
  if (!bookId) return false;
  try {
    // Check specific book purchase
    const stored = localStorage.getItem(`${STORAGE_PREFIX}${bookId}`);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && (parsed.accessCode || parsed.status === 'PAID_CONFIRMED')) {
        return true;
      }
    }

    // Check all purchases store
    const allPurchases = localStorage.getItem('econ_all_book_purchases');
    if (allPurchases) {
      const list: BookPurchaseRecord[] = JSON.parse(allPurchases);
      if (Array.isArray(list) && list.some(p => p.bookId === bookId && p.status === 'PAID_CONFIRMED')) {
        return true;
      }
    }
  } catch (e) {
    console.warn('Error reading book purchase state:', e);
  }
  return false;
}

/**
 * Retrieve saved purchase record for a given book
 */
export function getBookPurchase(bookId: string): BookPurchaseRecord | null {
  if (!bookId) return null;
  try {
    const stored = localStorage.getItem(`${STORAGE_PREFIX}${bookId}`);
    if (stored) {
      return JSON.parse(stored);
    }
    const allPurchases = localStorage.getItem('econ_all_book_purchases');
    if (allPurchases) {
      const list: BookPurchaseRecord[] = JSON.parse(allPurchases);
      if (Array.isArray(list)) {
        const match = list.find(p => p.bookId === bookId && p.status === 'PAID_CONFIRMED');
        if (match) return match;
      }
    }
  } catch (e) {
    console.warn('Error reading book purchase details:', e);
  }
  return null;
}

/**
 * Retrieve unlocked FlipHTML5 URL cached on a verified purchase record
 */
export function getUnlockedFlipUrl(bookId: string): string | null {
  const rec = getBookPurchase(bookId);
  return rec?.flipHtml5Url || null;
}

/**
 * Store a verified purchase record locally and notify listeners
 */
export function recordBookPurchase(record: BookPurchaseRecord): void {
  if (!record || !record.bookId) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${record.bookId}`, JSON.stringify(record));

    // Also append to all purchases list
    const allStored = localStorage.getItem('econ_all_book_purchases');
    let list: BookPurchaseRecord[] = allStored ? JSON.parse(allStored) : [];
    if (!Array.isArray(list)) list = [];
    // Replace existing if any
    list = list.filter(p => p.id !== record.id && p.accessCode !== record.accessCode);
    list.unshift(record);
    localStorage.setItem('econ_all_book_purchases', JSON.stringify(list));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('econ_book_purchase_updated', { detail: { bookId: record.bookId } }));
    }
  } catch (e) {
    console.warn('Error saving book purchase record:', e);
  }
}
