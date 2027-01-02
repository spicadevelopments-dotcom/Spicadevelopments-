import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, MessageCircle, Send, X } from 'lucide-react';
import type { Product } from './catalog';
import { supabase } from './lib/supabase';

type Props = { products: Product[]; selectedProduct?: Product | null; onClose?: () => void };
type CareType = 'private_question' | 'product_comment';

export default function CustomerCare({ products, selectedProduct, onClose }: Props) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<CareType>('private_question');
  const [productId, setProductId] = useState(selectedProduct?.id ?? '');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const isOpen = open || Boolean(selectedProduct);
  const activeType: CareType = selectedProduct && !open ? 'private_question' : type;
  const activeProductId = selectedProduct && !open ? selectedProduct.id : productId;

  useEffect(() => {
    const openEnquiry = () => {
      setType('private_question');
      setProductId(selectedProduct?.id ?? '');
      setOpen(true);
      setError('');
      setSubmitted(false);
    };
    window.addEventListener('slb:open-customer-care', openEnquiry);
    return () => window.removeEventListener('slb:open-customer-care', openEnquiry);
  }, [selectedProduct]);

  function start(nextType: CareType) {
    setType(nextType);
    setProductId(selectedProduct?.id ?? '');
    setOpen(true);
    setError('');
    setSubmitted(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim().length < 10) { setError('Please provide at least 10 characters so the store can understand your message.'); return; }
    if (activeType === 'private_question' && !email.trim() && !phone.trim()) {
      setError('Please provide an email address or phone number so the store can respond privately.');
      return;
    }
    if (activeType === 'product_comment' && !activeProductId) { setError('Choose the product your comment is about.'); return; }
    if (!supabase) { setError('Customer care is temporarily unavailable. Please try again later.'); return; }
    setBusy(true);
    setError('');
    const { error: insertError } = await supabase.from('feedback_submissions').insert({
      name: name.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      category: activeType === 'product_comment' ? 'products' : 'general',
      rating: activeType === 'product_comment' ? rating : 5,
      message: message.trim(),
      submission_type: activeType,
      product_id: activeProductId || null,
    });
    setBusy(false);
    if (insertError) { setError('Your message could not be saved. Please check the details and try again.'); return; }
    setSubmitted(true);
  }

  function close() {
    setOpen(false);
    if (submitted) { setName(''); setEmail(''); setPhone(''); setMessage(''); setRating(5); setSubmitted(false); }
    setError('');
    if (selectedProduct) onClose?.();
  }

  return <>
    <div className="customer-care-launcher">
      <button className="customer-care-private" type="button" onClick={() => start('private_question')}><MessageCircle size={16}/> Ask privately</button>
    </div>
    {isOpen && <div className="feedback-overlay" onClick={close}>
      <section className="feedback-panel customer-care-panel" role="dialog" aria-modal="true" aria-labelledby="customer-care-title" onClick={(event) => event.stopPropagation()}>
        <div className="feedback-head">
          <div><p className="eyebrow">CUSTOMER CARE</p><h2 id="customer-care-title">{submitted ? 'Message received' : activeType === 'private_question' ? 'Ask us privately' : 'Share your product experience'}</h2><p>{submitted ? 'Your message has been saved for the store team.' : 'A real person at the store can review your message.'}</p></div>
          <button className="icon-button" type="button" onClick={close} aria-label="Close customer care"><X/></button>
        </div>
        {submitted ? <div className="feedback-success"><CheckCircle2 size={38}/><h3>Thank you for contacting us.</h3><p>Your message is private and visible only to authorised store administrators. If you provided contact details, the store can follow up using those details.</p><button className="primary-button feedback-submit" type="button" onClick={close}>Done</button></div> : <form className="feedback-form" onSubmit={submit}>
          <label>What would you like to do?
            <select value={activeType} onChange={(event) => { setProductId(activeProductId); setType(event.target.value as CareType); setOpen(true); setError(''); }}>
              <option value="private_question">Ask a private question</option>
              <option value="product_comment">Comment on a product</option>
            </select>
          </label>
          {activeType === 'product_comment' && <label>Product
            <select required value={activeProductId} onChange={(event) => setProductId(event.target.value)}>
              <option value="">Choose a product</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </label>}
          {activeType === 'product_comment' && <label>Your rating
            <span className="feedback-rating" aria-label={rating + ' out of 5 stars'}>{[1,2,3,4,5].map((value) => <button key={value} type="button" className={value <= rating ? 'selected' : ''} onClick={() => setRating(value)} aria-label={'Rate ' + value + ' out of 5'}>{value}★</button>)}</span>
          </label>}
          <label>{activeType === 'private_question' ? 'Your question' : 'Your product comment'}
            <textarea required minLength={10} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={activeType === 'private_question' ? 'Ask what you need to know. You do not need to share intimate or sensitive personal details.' : 'Tell us about your experience, observations or concerns…'}/>
          </label>
          <label>Your name (optional)<input maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Name"/></label>
          <label>Email address (optional)<input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/></label>
          <label>Phone number (optional)<input type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+256…"/></label>
          {activeType === 'private_question' && <p className="feedback-hint">Please provide an email address or phone number so the store can reply. Avoid sending medical records, intimate images or highly sensitive personal information.</p>}
          {activeType === 'product_comment' && <p className="feedback-hint">Product comments are private and reviewed by the store. They are not automatically published as public reviews.</p>}
          {error && <p className="feedback-error" role="alert">{error}</p>}
          <button className="primary-button feedback-submit" type="submit" disabled={busy}>{busy ? 'Sending…' : <><Send size={16}/> Send privately</>}</button>
        </form>}
      </section>
    </div>}
  </>;
}
