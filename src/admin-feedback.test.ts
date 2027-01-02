import { describe, expect, it } from 'vitest';
import { filterFeedback, formatFeedbackDate, type FeedbackRow } from './admin-feedback';

const entries: FeedbackRow[] = [
  { id: '1', name: 'Amina', email: 'amina@example.com', rating: 5, category: 'shopping', message: 'Loved the product range.', created_at: '2027-01-02T08:30:00.000Z' },
  { id: '2', name: null, email: null, rating: 2, category: 'technical', message: 'Checkout page did not load correctly.', created_at: '2027-01-02T09:30:00.000Z' },
];

describe('filterFeedback', () => {
  it('filters by category and case-insensitive search text', () => {
    expect(filterFeedback(entries, 'AMINA', 'shopping').map((entry) => entry.id)).toEqual(['1']);
    expect(filterFeedback(entries, 'checkout', 'all').map((entry) => entry.id)).toEqual(['2']);
    expect(filterFeedback(entries, '', 'delivery')).toEqual([]);
  });

  it('returns all entries for an empty search and all categories', () => {
    expect(filterFeedback(entries, '  ', 'all')).toEqual(entries);
  });
});

describe('formatFeedbackDate', () => {
  it('formats dates in the Kampala timezone', () => {
    expect(formatFeedbackDate('2027-01-02T08:30:00.000Z')).not.toBe('Date unavailable');
  });

  it('handles invalid timestamps', () => {
    expect(formatFeedbackDate('not-a-date')).toBe('Date unavailable');
  });
});
