export type CustomerOrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

const statusCopy: Record<CustomerOrderStatus, { label: string; message: string }> = {
  placed: { label: 'Order received', message: 'Your order has been received and is waiting for the store to confirm it.' },
  confirmed: { label: 'Order confirmed', message: 'The store has confirmed your order.' },
  preparing: { label: 'Being prepared', message: 'The store is preparing your items.' },
  ready_for_pickup: { label: 'Ready for pickup', message: 'Your order is ready. Please coordinate collection with the store.' },
  out_for_delivery: { label: 'Out for delivery', message: 'Your order is on its way to the delivery address.' },
  completed: { label: 'Completed', message: 'The store has marked this order as completed.' },
  cancelled: { label: 'Cancelled', message: 'This order has been cancelled. Contact the store if you need help.' },
};

export function getCustomerOrderStatus(status: string): { label: string; message: string } {
  if (Object.hasOwn(statusCopy, status)) return statusCopy[status as CustomerOrderStatus];
  return { label: status.replaceAll('_', ' '), message: 'Contact the store if you need an update about this order.' };
}

export function formatOrderDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-UG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Kampala',
  }).format(date);
}
