import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Save, Trash2 } from 'lucide-react';
import { supabase } from './lib/supabase';

export type BeautyArticle = {
  id: string; title: string; excerpt: string; content: string; category: string;
  cover_image_url: string | null; published_at: string | null;
};

export function BeautyJournal({ onRead }: { onRead: (article: BeautyArticle) => void }) {
  const [articles, setArticles] = useState<BeautyArticle[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!supabase) return;
    supabase.from('beauty_articles').select('id,title,excerpt,content,category,cover_image_url,published_at')
      .eq('is_published', true).order('published_at', { ascending: false }).limit(6)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError('Beauty inspiration is temporarily unavailable.');
        else setArticles((data ?? []) as BeautyArticle[]);
        setLoading(false);
      }, () => {
        if (active) { setError('Beauty inspiration is temporarily unavailable.'); setLoading(false); }
      });
    return () => { active = false; };
  }, []);
  return <section className="beauty-journal section-wrap" aria-labelledby="beauty-journal-title">
    <div className="section-heading"><div><p className="eyebrow">THE BEAUTY JOURNAL</p><h2 id="beauty-journal-title">A little inspiration for <em>you.</em></h2></div><p>Simple ideas and helpful guidance from Super Love Beauty.</p></div>
    {loading && <p className="empty-state" role="status">Loading beauty inspiration…</p>}
    {error && <p className="empty-state" role="status">{error}</p>}
    {!loading && !error && articles.length === 0 && <div className="journal-empty"><BookOpen size={25}/><strong>Fresh inspiration is on its way.</strong><p>Our beauty journal will feature helpful routines, product know-how and little moments of self-care.</p></div>}
    <div className="journal-grid">{articles.map((article) => <article className="journal-card" key={article.id}>
      {article.cover_image_url && <img src={article.cover_image_url} alt="" loading="lazy"/>}
      <div><p className="eyebrow">{article.category}</p><h3>{article.title}</h3><p>{article.excerpt}</p><button type="button" onClick={() => onRead(article)}>Read article <ArrowRight size={15}/></button></div>
    </article>)}</div>
  </section>;
}

type Draft = { title: string; excerpt: string; content: string; category: string; cover_image_url: string; is_published: boolean };
const emptyDraft: Draft = { title: '', excerpt: '', content: '', category: 'Beauty basics', cover_image_url: '', is_published: false };

export function BeautyJournalAdmin() {
  const [articles, setArticles] = useState<BeautyArticle[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function refresh() {
    if (!supabase) return;
    const { data, error: queryError } = await supabase.from('beauty_articles').select('id,title,excerpt,content,category,cover_image_url,published_at,is_published').order('created_at', { ascending: false });
    if (queryError) setError('Could not load beauty journal articles. Confirm the latest database migration is applied.');
    else setArticles((data ?? []) as BeautyArticle[]);
  }
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (draft.title.trim().length < 4 || draft.excerpt.trim().length < 10 || draft.content.trim().length < 30) {
      setError('Add a title, a useful summary and an article of at least 30 characters.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    const payload = { title: draft.title.trim(), excerpt: draft.excerpt.trim(), content: draft.content.trim(), category: draft.category.trim(), cover_image_url: draft.cover_image_url.trim() || null, is_published: draft.is_published, published_at: draft.is_published ? new Date().toISOString() : null };
    const result = editing ? await supabase.from('beauty_articles').update(payload).eq('id', editing) : await supabase.from('beauty_articles').insert(payload);
    if (result.error) setError('The article could not be saved. Check your connection and administrator access.');
    else { setDraft(emptyDraft); setEditing(null); setMessage('Beauty journal article saved.'); await refresh(); }
    setBusy(false);
  }
  function edit(article: BeautyArticle & { is_published?: boolean }) {
    setEditing(article.id);
    setDraft({ title: article.title, excerpt: article.excerpt, content: article.content, category: article.category, cover_image_url: article.cover_image_url ?? '', is_published: Boolean(article.is_published) });
  }
  async function remove(id: string) {
    if (!supabase || !window.confirm('Delete this beauty journal article? This cannot be undone.')) return;
    setBusy(true);
    const { error: deleteError } = await supabase.from('beauty_articles').delete().eq('id', id);
    if (deleteError) setError('The article could not be deleted.');
    else { setMessage('Article deleted.'); await refresh(); if (editing === id) { setEditing(null); setDraft(emptyDraft); } }
    setBusy(false);
  }
  return <section className="admin-card beauty-journal-admin">
    <h3>Beauty Tips &amp; Inspiration <span>({articles.length})</span></h3>
    <p className="admin-muted">Create helpful, factual articles for the Home page. Publish only guidance the store can verify; avoid medical claims and guaranteed outcomes.</p>
    <form className="admin-form" onSubmit={(event) => void save(event)}>
      <label>Article title<input required minLength={4} maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })}/></label>
      <label>Category<input required maxLength={40} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}/></label>
      <label>Short summary<textarea required minLength={10} maxLength={240} rows={2} value={draft.excerpt} onChange={(event) => setDraft({ ...draft, excerpt: event.target.value })}/></label>
      <label>Article content<textarea required minLength={30} maxLength={8000} rows={7} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })}/></label>
      <label>Cover image URL (optional)<input type="url" maxLength={2000} value={draft.cover_image_url} onChange={(event) => setDraft({ ...draft, cover_image_url: event.target.value })}/></label>
      <label className="admin-check"><input type="checkbox" checked={draft.is_published} onChange={(event) => setDraft({ ...draft, is_published: event.target.checked })}/> Publish on Home</label>
      <div className="admin-actions"><button className="primary-button" type="submit" disabled={busy}><Save size={15}/>{editing ? 'Save article' : 'Add article'}</button>{editing && <button className="admin-secondary" type="button" onClick={() => { setEditing(null); setDraft(emptyDraft); }}>Cancel edit</button>}</div>
    </form>
    {message && <p className="admin-notice" role="status">{message}</p>}{error && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-beauty-articles">{articles.map((article) => <article key={article.id}><div><strong>{article.title}</strong><small>{article.category} · {('is_published' in article && article.is_published) ? 'Published' : 'Draft'}</small></div><button className="admin-secondary" type="button" disabled={busy} onClick={() => edit(article as BeautyArticle & { is_published?: boolean })}>Edit</button><button className="admin-icon-button danger" type="button" disabled={busy} aria-label={'Delete ' + article.title} onClick={() => void remove(article.id)}><Trash2 size={15}/></button></article>)}</div>
  </section>;
}
