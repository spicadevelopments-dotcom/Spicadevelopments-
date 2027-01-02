import { useState, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';
import { formatUGX } from './catalog';
import { supabase } from './lib/supabase';

type OrderResult = {
  order_id: string;
  order_status: string;
  payment_status: string;
  fulfillment_method: string;
  total_ugx: number;
  created_at: string;
  items: { product_name: string; quantity: number; unit_price_ugx: number; line_total_ugx: number }[];
};

export default function OrderLookup({ onClose }: { onClose: () => void }) {
  const [orderId, setOrderId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [order, setOrder] = useState<OrderResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setError('Order tracking is not available right now.'); return; }
    setBusy(true);
    setError('');
    setOrder(null);
    try {
      const { data, error: requestError } = await supabase.functions.invoke('store-checkout', {
        body: { action: 'lookup', order_id: orderId.trim(), access_token: accessToken.trim() },
      });
      if (requestError || !data?.order) {
        setError(data?.error || 'We could not find that order. Check the reference and access code.');
        return;
      }
      setOrder(data.order as OrderResult);
    } catch {
      setError('A connection problem prevented order tracking. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="checkout-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="checkout-panel" role="dialog" aria-modal="true" aria-labelledby="lookup-title">
      <div className="checkout-heading"><div><p className="eyebrow">SUPER LOVE BEAUTY</p><h2 id="lookup-title">Track your order</h2></div><button className="icon-button" type="button" aria-label="Close order tracking" onClick={onClose} disabled={busy}><X /></button></div>
      <form className="checkout-form" onSubmit={lookup}>
        <label className="checkout-full-field">Order reference<input required value={orderId} onChange={(event) => setOrderId(event.target.value)} /></label>
        <label className="checkout-full-field">Private access code<input required value={accessToken} onChange={(event) => setAccessToken(event.target.value)} autoComplete="off" /></label>
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Checking…' : <><Search size={16}/> Find order</>}</button>
      </form>
      {order && <div className="lookup-result">
        <p><span>Order status</span><strong>{order.order_status.replaceAll('_', ' ')}</strong></p>
        <p><span>Payment status</span><strong>{order.payment_status.replaceAll('_', ' ')}</strong></p>
        <p><span>Fulfilment</span><strong>{order.fulfillment_method}</strong></p>
        <p><span>Order total</span><strong>{formatUGX(order.total_ugx)}</strong></p>
        <h3>Items</h3>
        {order.items.map((item, index) => <p className="lookup-item" key={`${item.product_name}-${index}`}><span>{item.product_name} × {item.quantity}</span><strong>{formatUGX(item.line_total_ugx)}</strong></p>)}
        <small>Payment is only confirmed once the store verifies receipt.</small>
      </div>}
    </section>
  </div>;
}
