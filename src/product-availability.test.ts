import { describe, expect, it } from 'vitest';
import { getProductAvailability } from './product-availability';

describe('getProductAvailability', () => {
  it('keeps products with stock available to order', () => {
    expect(getProductAvailability({ stockQuantity: 4 })).toBe('available');
  });

  it('marks zero-stock products as unavailable without hiding them', () => {
    expect(getProductAvailability({ stockQuantity: 0 })).toBe('out-of-stock');
  });

  it('preserves compatibility for demo products without a stock field', () => {
    expect(getProductAvailability({})).toBe('available');
  });
});
