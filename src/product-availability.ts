import type { Product } from './catalog';

export type ProductAvailability = 'available' | 'out-of-stock';

/** A zero stock count keeps a product discoverable while preventing new cart additions. */
export function getProductAvailability(product: Pick<Product, 'stockQuantity'>): ProductAvailability {
  return product.stockQuantity === 0 ? 'out-of-stock' : 'available';
}
