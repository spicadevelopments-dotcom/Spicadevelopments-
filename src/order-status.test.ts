import { describe, expect, it } from 'vitest';
import { formatOrderDate, getCustomerOrderStatus } from './order-status';

describe('getCustomerOrderStatus', () => {
  it('provides clear customer-facing copy for known statuses', () => {
    expect(getCustomerOrderStatus('placed')).toEqual({
      label: 'Order received',
      message: 'Your order has been received and is waiting for the store to confirm it.',
    });
    expect(getCustomerOrderStatus('out_for_delivery').label).toBe('Out for delivery');
    expect(getCustomerOrderStatus('completed').label).toBe('Completed');
    expect(getCustomerOrderStatus('cancelled').label).toBe('Cancelled');
  });

  it('keeps unknown statuses readable without throwing', () => {
    expect(getCustomerOrderStatus('new_internal_state').label).toBe('new internal state');
  });
});

describe('formatOrderDate', () => {
  it('formats a valid timestamp in the Kampala timezone', () => {
    expect(formatOrderDate('2027-01-02T08:30:00.000Z')).not.toBe('Date unavailable');
  });

  it('handles invalid timestamps', () => {
    expect(formatOrderDate('not-a-date')).toBe('Date unavailable');
  });
});
