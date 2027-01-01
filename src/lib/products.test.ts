import { describe, expect, it } from 'vitest';
import { mapProductRow, type ProductRow } from './products';

const row: ProductRow = {
  id: 'product-1',
  name: 'Glow Serum',
  category_id: 'category-1',
  description: 'Daily hydrating serum.',
  image_url: 'https://example.com/glow.webp',
  price_ugx: 45000,
  is_featured: true,
  categories: { name: 'Skincare' },
};

describe('Supabase product mapping', () => {
  it('maps database fields into the storefront product model', () => {
    expect(mapProductRow(row)).toEqual({
      id: 'product-1',
      name: 'Glow Serum',
      category: 'Skincare',
      price: 45000,
      description: 'Daily hydrating serum.',
      image: 'https://example.com/glow.webp',
      featured: true,
    });
  });

  it('uses safe fallbacks for missing category and image values', () => {
    expect(mapProductRow({ ...row, categories: null, image_url: null })).toMatchObject({
      category: 'Beauty',
      image: '',
    });
  });
});
