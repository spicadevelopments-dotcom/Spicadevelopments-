import { useState, type FormEvent } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { Product } from './catalog';
import { formatUGX } from './catalog';
import { supabase } from './lib/supabase';

type CheckoutLine = { product: Product; quantity: number };
type Props = {
  lines: CheckoutLine[];
  subtotal: number;
  onClose: () => void;
  onPlaced: () => void;
};

export default function Checkout({ lines, subtotal, onClose, onPlaced }: Props) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState<'cash_on_delivery' | 'mtn_momo' | 'airtel_money' | 'pay_on_pickup'>('cash_on_delivery');
  const [notes, setNotes] = useState('');
  const [discountCode, setDiscountCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<{ order_id: string; total_ugx: number } | null>(null);
  const [accessToken, setAccessToken] = useState('');
  const displayedSubtotal = discountCode.trim() ? lines.reduce((sum, line) => sum + (line.product.campaignDiscountPercent ? (line.product.compareAtPrice ?? line.product.price) : line.product.price) * line.quantity, 0) : subtotal;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || lines.length === 0) {
      setError('Checkout is not available. Please try again later.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke('store-checkout', {
        body: {
          action: 'create',
          customer: {
            name: name.trim(),
            phone: phone.trim(),
            email: email.trim(),
            fulfillment_method: fulfillment,
            delivery_address: fulfillment === 'delivery' ? address.trim() : '',
            payment_method: payment,
            notes: notes.trim(),
          },
          items: lines.map(({ product, quantity }) => ({ product_id: product.id, quantity })),
          discount_code: discountCode.trim() || null,
          expected_amount_ugx: displayedSubtotal,
        },
      });
      if (requestError || !data?.order?.order_id) {
        setError(data?.error || 'We could not place your order. Please check your details and try again.');
        return;
      }
      setOrder(data.order);
      setAccessToken(typeof data.access_token === 'string' ? data.access_token : '');
      onPlaced();
    } catch {
      setError('A connection problem prevented checkout. Your order was not confirmed; please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="checkout-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="checkout-panel" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
      <div className="checkout-heading">
        <div><p className="eyebrow">SUPER LOVE BEAUTY</p><h2 id="checkout-title">{order ? 'Order received' : 'Complete your order'}</h2></div>
        <button className="icon-button" type="button" aria-label="Close checkout" onClick={onClose} disabled={busy}><X /></button>
      </div>
      {order ? <div className="checkout-success">
        <CheckCircle2 size={42} />
        <h3>Thank you, {name}.</h3>
        <p>Your order has been placed successfully.</p>
        <div className="checkout-reference"><span>Order reference</span><strong>{order.order_id}</strong><span>Order total</span><strong>{formatUGX(order.total_ugx)}</strong></div>
        {accessToken && <div className="checkout-access"><strong>Keep this private order access code</strong><p>Save this code with your order reference. Use the Track order link on the storefront to check your order status. It will not be shown again.</p><code>{accessToken}</code></div>}
        <p className="checkout-payment-note">Payment is not yet marked as received. The store will verify Mobile Money payments manually.</p>
        <button className="primary-button" type="button" onClick={onClose}>Continue shopping</button>
      </div> : <form className="checkout-form" onSubmit={submit}>
        <div className="checkout-summary">
          <span>{lines.reduce((sum, line) => sum + line.quantity, 0)} items in your bag</span>
          <strong>{formatUGX(displayedSubtotal)}</strong>
          <small>{discountCode.trim() ? 'A discount code replaces the automatic campaign discount; offers do not stack.' : 'Any active campaign discount is included. Final price and stock are checked securely when you place the order.'}</small>
        </div>
        <div className="checkout-fields">
          <label>Full name<input required maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Phone number<input required type="tel" maxLength={30} autoComplete="tel" placeholder="+256 7XX XXX XXX" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>Email (optional)<input type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        </div>
        <fieldset className="checkout-choice"><legend>How would you like to receive your order?</legend>
          <label><input type="radio" name="fulfillment" checked={fulfillment === 'delivery'} onChange={() => { setFulfillment('delivery'); if (payment === 'pay_on_pickup') setPayment('cash_on_delivery'); }} /> Delivery</label>
          <label><input type="radio" name="fulfillment" checked={fulfillment === 'pickup'} onChange={() => { setFulfillment('pickup'); if (payment === 'cash_on_delivery') setPayment('pay_on_pickup'); }} /> Shop pickup</label>
        </fieldset>
        {fulfillment === 'delivery' && <label className="checkout-full-field">Delivery address<textarea required maxLength={500} rows={3} placeholder="Area, street, building and directions" value={address} onChange={(event) => setAddress(event.target.value)} /></label>}
        <fieldset className="checkout-choice"><legend>Payment method</legend>
          <label><input type="radio" name="payment" checked={payment === 'cash_on_delivery'} onChange={() => setPayment('cash_on_delivery')} /> Cash on delivery</label>
          <label><input type="radio" name="payment" checked={payment === 'mtn_momo'} onChange={() => setPayment('mtn_momo')} /> MTN Mobile Money</label>
          <label><input type="radio" name="payment" checked={payment === 'airtel_money'} onChange={() => setPayment('airtel_money')} /> Airtel Money</label>
          <label><input type="radio" name="payment" checked={payment === 'pay_on_pickup'} onChange={() => setPayment('pay_on_pickup')} /> Pay on pickup</label>
        </fieldset>
        <label className="checkout-full-field">Discount code (optional)<input maxLength={64} autoCapitalize="characters" value={discountCode} onChange={(event) => setDiscountCode(event.target.value)} /></label>
        <label className="checkout-full-field">Order notes (optional)<textarea maxLength={1000} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <div className="checkout-submit-row"><span>Total before server-validated discounts: <strong>{formatUGX(subtotal)}</strong></span><button className="primary-button" type="submit" disabled={busy || lines.length === 0}>{busy ? 'Placing order…' : 'Place order'}</button></div>
        <p className="checkout-disclaimer">Mobile Money payments remain unverified until Super Love Beauty confirms receipt. No payment is collected by this website.</p>
      </form>}
    </section>
  </div>;
}
