import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, MessageCircle, Send, Star, X } from 'lucide-react';
import { supabase } from './lib/supabase';

const EMAIL = 'spicadevelopments@gmail.com';
const WHATSAPP = '256703294413';
const categories = [
  ['general', 'General feedback'],
  ['shopping', 'Shopping experience'],
  ['checkout', 'Checkout and payment'],
  ['delivery', 'Delivery and pickup'],
  ['products', 'Products and catalogue'],
  ['technical', 'Report a problem'],
] as const;

export default function Feedback() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState('general');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [deliveryText, setDeliveryText] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim().length < 10) {
      setError('Please add a little more detail (at least 10 characters).');
      return;
    }
    const payload = {
      name: name.trim() || null,
      email: email.trim() || null,
      category,
      rating,
      message: message.trim(),
    };
    const summary = [
      'Super Love Beauty — Website Feedback',
      'Name: ' + (payload.name || 'Not provided'),
      'Email: ' + (payload.email || 'Not provided'),
      'Category: ' + category,
      'Rating: ' + rating + '/5',
      '',
      payload.message,
    ].join('\\n');
    setDeliveryText(summary);
    if (!supabase) {
      setError('Feedback storage is temporarily unavailable. You can still send your feedback directly below.');
      return;
    }
    setBusy(true);
    setError('');
    const { error: insertError } = await supabase.from('feedback_submissions').insert(payload);
    setBusy(false);
    if (insertError) {
      setError('We could not save your feedback right now. Please send it directly using email or WhatsApp below.');
      return;
    }
    const summary = [
      'Super Love Beauty — Website Feedback',
      'Name: ' + (payload.name || 'Not provided'),
      'Email: ' + (payload.email || 'Not provided'),
      'Category: ' + category,
      'Rating: ' + rating + '/5',
      '',
      payload.message,
    ].join('\n');
    setDeliveryText(summary);
    setSubmitted(true);
  }

  const emailUrl = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Super Love Beauty website feedback') + '&body=' + encodeURIComponent(deliveryText);
  const whatsappUrl = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(deliveryText);

  function close() {
    setOpen(false);
    setError('');
    if (submitted) {
      setSubmitted(false);
      setName('');
      setEmail('');
      setCategory('general');
      setRating(5);
      setMessage('');
      setDeliveryText('');
    }
  }

  return <>
    <button className="feedback-launcher" onClick={() => setOpen(true)} aria-label="Give feedback about Super Love Beauty">
      <MessageCircle size={17}/> Share feedback
    </button>
    {open && <div className="feedback-overlay" onClick={close}>
      <section className="feedback-panel" role="dialog" aria-modal="true" aria-labelledby="feedback-title" onClick={(event) => event.stopPropagation()}>
        <div className="feedback-head">
          <div><p className="eyebrow">YOUR VOICE MATTERS</p><h2 id="feedback-title">{submitted ? 'Thank you for helping us grow.' : 'How are we doing?'}</h2><p>{submitted ? 'Your feedback has been saved securely.' : 'Tell us what you love or what we can improve.'}</p></div>
          <button className="icon-button" onClick={close} aria-label="Close feedback"><X/></button>
        </div>
        {submitted ? <div className="feedback-success">
          <CheckCircle2 size={38}/>
          <h3>Feedback received!</h3>
          <p>Your feedback is saved in the store database. To deliver a copy directly to the owner, choose email or WhatsApp below and press Send in the app that opens.</p>
          <div className="feedback-delivery">
            <a href={emailUrl}><Mail size={18}/> Email feedback</a>
            <a href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={18}/> WhatsApp feedback</a>
          </div>
          <p className="feedback-hint">Email: {EMAIL} · WhatsApp: +256 703 294 413</p>
          <button className="primary-button feedback-submit" onClick={close}>Done</button>
        </div> : <form className="feedback-form" onSubmit={submit}>
          <label>Your rating
            <span className="feedback-rating" aria-label={rating + ' out of 5 stars'}>{[1,2,3,4,5].map((value) => <button key={value} type="button" className={value <= rating ? 'selected' : ''} onClick={() => setRating(value)} aria-label={'Rate ' + value + ' out of 5'}><Star size={22} fill={value <= rating ? 'currentColor' : 'none'}/></button>)}</span>
          </label>
          <label>What is this about?
            <select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>
          </label>
          <label>Your feedback
            <textarea required minLength={10} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Share your experience, ideas or report a problem…" />
          </label>
          <label>Your name (optional)<input maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Name"/></label>
          <label>Email address (optional)<input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/></label>
          {error && <><p className="feedback-error" role="alert">{error}</p><div className="feedback-delivery"><a href={emailUrl}><Mail size={18}/> Email feedback</a><a href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={18}/> WhatsApp feedback</a></div></>}
          <p className="feedback-hint">Your feedback is stored for the store owner. You can also send it directly by email or WhatsApp after submitting.</p>
          <button className="primary-button feedback-submit" type="submit" disabled={busy}>{busy ? 'Sending…' : <><Send size={16}/> Submit feedback</>}</button>
        </form>}
      </section>
    </div>}
  </>;
}
