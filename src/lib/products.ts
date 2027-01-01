import { supabase } from './supabase';
import type { Product } from '../catalog';

export type ProductRow = {
  id: string;
  name: string;
  category_id: string | null;
  description: string;
  image_url: string | null;
  price_ugx: number;
  is_featured: boolean;
  categories?: { name: string } | null;
};

export function mapProductRow(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    category: row.categories?.name ?? 'Beauty',
    price: row.price_ugx,
    description: row.description,
    image: row.image_url ?? '',
    featured: row.is_featured,
  };
}

export async function fetchActiveProducts(): Promise<Product[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('products')
    .select('id,name,description,image_url,price_ugx,is_featured,categories(name)')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error) throw new Error('Unable to load products right now. Please try again later.');

  return ((data ?? []) as unknown as ProductRow[]).map(mapProductRow);
}
