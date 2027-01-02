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
  stock_quantity: number;
  manufacturer?: string | null;
  ingredients?: string | null;
  usage_instructions?: string | null;
  suitability_notes?: string | null;
  information_source?: string | null;
  expected_timeframe?: string | null;
  timeframe_source?: string | null;
  compare_at_price_ugx?: number | null;
  categories?: { name: string } | null;
};

export function mapProductRow(row: ProductRow): Product {
  const compareAtPrice = row.compare_at_price_ugx && row.compare_at_price_ugx > row.price_ugx ? row.compare_at_price_ugx : undefined;
  return {
    id: row.id,
    name: row.name,
    category: row.categories?.name ?? 'Beauty',
    price: row.price_ugx,
    description: row.description,
    image: row.image_url ?? '',
    featured: row.is_featured,
    stockQuantity: row.stock_quantity,
    manufacturer: row.manufacturer ?? undefined,
    ingredients: row.ingredients ?? undefined,
    usageInstructions: row.usage_instructions ?? undefined,
    suitabilityNotes: row.suitability_notes ?? undefined,
    informationSource: row.information_source ?? undefined,
    expectedTimeframe: row.expected_timeframe ?? undefined,
    timeframeSource: row.timeframe_source ?? undefined,
    compareAtPrice,
    discountPercent: compareAtPrice ? Math.round((compareAtPrice - row.price_ugx) / compareAtPrice * 100) : undefined,
  };
}

export async function fetchActiveProducts(): Promise<Product[]> {
  if (!supabase) return [];

  const [{ data, error }, { data: campaign, error: campaignError }] = await Promise.all([
    supabase.from('products')
    .select('id,name,description,image_url,price_ugx,compare_at_price_ugx,is_featured,stock_quantity,manufacturer,ingredients,usage_instructions,suitability_notes,information_source,expected_timeframe,timeframe_source,categories(name)')
    .eq('is_active', true)
    .order('created_at', { ascending: false }),
    supabase.from('promotion_campaigns').select('name,discount_percent,ends_at').eq('is_active', true).lte('starts_at', new Date().toISOString()).gt('ends_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);

  if (error) throw new Error('Unable to load products right now. Please try again later.');
  if (campaignError) throw new Error('Unable to load current promotion details. Please try again later.');

  return ((data ?? []) as unknown as ProductRow[]).map((row) => {
    const product = mapProductRow(row);
    if (!campaign) return product;
    const percent = Number(campaign.discount_percent);
    const original = product.price;
    return { ...product, price: Math.floor(original * (100 - percent) / 100), compareAtPrice: original, discountPercent: percent, campaignDiscountPercent: percent };
  });
}
