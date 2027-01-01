import { describe, expect, it } from 'vitest';
import { formatUGX, products } from './catalog';

describe('Super Love Beauty catalogue', () => {
  it('contains uniquely identified demo products', () => {
    expect(products.length).toBeGreaterThan(0);
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length);
  });

  it('uses non-negative UGX prices', () => {
    expect(products.every((product) => product.price >= 0)).toBe(true);
    expect(formatUGX(45000)).toContain('45,000');
  });
});