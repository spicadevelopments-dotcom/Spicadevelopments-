import { describe, expect, it } from 'vitest';
import { clampProductQuantity, MAX_CART_LINES, MAX_PRODUCT_QUANTITY } from './cart';

describe('cart quantity constraints', () => {
  it('allows quantities from one through the server maximum', () => {
    expect(clampProductQuantity(0, 1)).toBe(1);
    expect(clampProductQuantity(19, 1)).toBe(MAX_PRODUCT_QUANTITY);
  });

  it('does not allow a product quantity above the checkout limit', () => {
    expect(clampProductQuantity(20, 1)).toBe(MAX_PRODUCT_QUANTITY);
    expect(clampProductQuantity(25, 1)).toBe(MAX_PRODUCT_QUANTITY);
  });

  it('removes a line when its quantity reaches zero', () => {
    expect(clampProductQuantity(1, -1)).toBe(0);
    expect(clampProductQuantity(0, -1)).toBe(0);
  });

  it('rejects non-integer quantity inputs safely', () => {
    expect(clampProductQuantity(1.5, 1)).toBe(0);
    expect(clampProductQuantity(1, 0.5)).toBe(0);
  });
  it('keeps the cart line limit aligned with checkout', () => {
    expect(MAX_CART_LINES).toBe(30);
  });

});
