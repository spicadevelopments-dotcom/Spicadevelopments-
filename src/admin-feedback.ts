export type FeedbackCategory = 'general' | 'shopping' | 'checkout' | 'delivery' | 'products' | 'technical';

export type FeedbackRow = {
  id: string;
  name: string | null;
  email: string | null;
  rating: number;
  category: FeedbackCategory;
  message: string;
  created_at: string;
  phone?: string | null;
  submission_type?: 'feedback' | 'private_question' | 'product_comment';
  product_id?: string | null;
  status?: 'new' | 'in_review' | 'answered' | 'resolved';
  owner_reply?: string | null;
  owner_reply_saved_at?: string | null;
};

export const feedbackCategoryLabels: Record<FeedbackCategory, string> = {
  general: 'General feedback',
  shopping: 'Shopping experience',
  checkout: 'Checkout and payment',
  delivery: 'Delivery and pickup',
  products: 'Products and catalogue',
  technical: 'Report a problem',
};

export function filterFeedback(
  feedback: FeedbackRow[],
  search: string,
  category: 'all' | FeedbackCategory,
): FeedbackRow[] {
  const query = search.trim().toLocaleLowerCase();
  return feedback.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category;
    const searchableText = [item.name ?? '', item.email ?? '', item.message, feedbackCategoryLabels[item.category]]
      .join(' ')
      .toLocaleLowerCase();
    return matchesCategory && (!query || searchableText.includes(query));
  });
}

export function formatFeedbackDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-UG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Kampala',
  }).format(date);
}
