export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string;
  image: string;
  featured?: boolean;
  compareAtPrice?: number;
  discountPercent?: number;
  campaignDiscountPercent?: number;
  stockQuantity?: number;
  manufacturer?: string;
  ingredients?: string;
  usageInstructions?: string;
  suitabilityNotes?: string;
  informationSource?: string;
  expectedTimeframe?: string;
  timeframeSource?: string;
};

export const products: Product[] = [
  { id: 'glow-serum', name: 'Radiance Glow Serum', category: 'Skincare', price: 45000, description: 'A lightweight daily serum for a fresh, radiant-looking finish.', image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=85', featured: true },
  { id: 'soft-lipstick', name: 'Velvet Matte Lipstick', category: 'Makeup', price: 28000, description: 'A rich, comfortable colour for an elegant everyday look.', image: 'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=900&q=85', featured: true },
  { id: 'body-butter', name: 'Silky Body Butter', category: 'Body care', price: 38000, description: 'A nourishing-feel body moisturiser for your daily routine.', image: 'https://images.unsplash.com/photo-1601049541289-9b1b7bbbfe19?auto=format&fit=crop&w=900&q=85' },
  { id: 'beauty-brushes', name: 'Essential Brush Set', category: 'Accessories', price: 55000, description: 'A versatile brush set for a polished makeup application.', image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=85' },
];

export const formatUGX = (amount: number): string =>
  new Intl.NumberFormat('en-UG', { style: 'currency', currency: 'UGX', maximumFractionDigits: 0 }).format(amount);