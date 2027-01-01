export const MAX_PRODUCT_QUANTITY = 20;
export const MAX_CART_LINES = 30;

export function clampProductQuantity(current: number, change: number): number {
  if (!Number.isSafeInteger(current) || !Number.isSafeInteger(change)) return 0;
  return Math.max(0, Math.min(MAX_PRODUCT_QUANTITY, current + change));
}
