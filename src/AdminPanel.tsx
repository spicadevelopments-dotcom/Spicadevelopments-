import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ImagePlus, LogOut, Plus, Save, Trash2, X } from 'lucide-react';
import { formatUGX } from './catalog';
import { supabase } from './lib/supabase';

type Category = { id: string; name: string; slug: string };
type ProductRow = {
  id: string; name: string; slug: string; category_id: string | null;
  description: string; image_url: string | null; price_ugx: number;
  stock_quantity: number; is_active: boolean; is_featured: boolean;
};
type ProductDraft = {
  name: string; category_id: string; description: string; image_url: string;
  price_ugx: string; stock_quantity: string; is_active: boolean; is_featured: boolean;
};
const emptyDraft: ProductDraft = {
  name: '', category_id: '', description: '', image_url: '', price_ugx: '',
  stock_quantity: '0', is_active: true, is_featured: false,
};
const slugify = (value: string) => value.trim().toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function AdminPanel({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('spicadevelopments@gmail.com');
  const [password, setPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    setError('');
    const [categoryResult, productResult] = await Promise.all([
      supabase.from('categories').select('id,name,slug').order('sort_order'),
      supabase.from('products').select('id,name,slug,category_id,description,image_url,price_ugx,stock_quantity,is_active,is_featured').order('created_at', { ascending: false }),
    ]);
    if (categoryResult.error || productResult.error) {
      setError('Unable to load store data. Check the administrator permissions and try again.');
    } else {
      setCategories((categoryResult.data ?? []) as Category[]);
      setProducts((productResult.data ?? []) as ProductRow[]);
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      if (!supabase) {
        setError('Connect the Supabase project before using owner tools.');
        setChecking(false);
        return;
      }
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data.user) {
        setChecking(false);
        return;
      }
      if (data.user.app_metadata?.role !== 'admin') {
        await supabase.auth.signOut();
        if (active) {
          setError('This account does not have owner administrator access.');
          setChecking(false);
        }
        return;
      }
      setSignedIn(true);
      setChecking(false);
      await loadData();
    }
    void checkSession();
    return () => { active = false; };
  }, [loadData]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setError('Supabase is not configured.'); return; }
    setBusy(true); setError('');
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setPassword('');
    if (authError || !data.user) {
      setError('Sign-in failed. Check the email and password, then try again.');
    } else if (data.user.app_metadata?.role !== 'admin') {
      await supabase.auth.signOut();
      setError('This account is not authorised to manage the store.');
    } else {
      setSignedIn(true);
      setNotice('Owner access verified.');
      await loadData();
    }
    setBusy(false);
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setSignedIn(false); setProducts([]); setCategories([]); setDraft(emptyDraft); setEditingId(null);
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !categoryName.trim()) return;
    setBusy(true); setError('');
    const name = categoryName.trim();
    const { error: insertError } = await supabase.from('categories').insert({ name, slug: slugify(name), sort_order: categories.length });
    if (insertError) setError('Could not add this category. Check whether its name already exists.');
    else { setCategoryName(''); setNotice('Category added.'); await loadData(); }
    setBusy(false);
  }

  async function uploadImage(file?: File) {
    if (!supabase || !file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP image no larger than 5 MB.'); return;
    }
    setBusy(true); setError('');
    const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
    const path = `${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) setError('Image upload failed. Confirm your administrator access and try again.');
    else {
      const { data } = supabase.storage.from('product-images').getPublicUrl(path);
      setDraft((current) => ({ ...current, image_url: data.publicUrl }));
      setNotice('Image uploaded.');
    }
    setBusy(false);
  }

  function editProduct(product: ProductRow) {
    setEditingId(product.id);
    setDraft({
      name: product.name, category_id: product.category_id ?? '', description: product.description,
      image_url: product.image_url ?? '', price_ugx: String(product.price_ugx),
      stock_quantity: String(product.stock_quantity), is_active: product.is_active, is_featured: product.is_featured,
    });
    setError('');
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const price = Number(draft.price_ugx), stock = Number(draft.stock_quantity);
    if (!draft.name.trim() || !Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(stock) || stock < 0) {
      setError('Enter a product name, a valid whole-number UGX price and a stock quantity of zero or more.'); return;
    }
    setBusy(true); setError('');
    const values = {
      name: draft.name.trim(), slug: slugify(draft.name), category_id: draft.category_id || null,
      description: draft.description.trim(), image_url: draft.image_url.trim() || null,
      price_ugx: price, stock_quantity: stock, is_active: draft.is_active, is_featured: draft.is_featured,
    };
    const result = editingId
      ? await supabase.from('products').update(values).eq('id', editingId)
      : await supabase.from('products').insert(values);
    if (result.error) setError('Could not save the product. Check for a duplicate product name or try again.');
    else { setDraft(emptyDraft); setEditingId(null); setNotice(editingId ? 'Product updated.' : 'Product added.'); await loadData(); }
    setBusy(false);
  }

  async function deleteProduct(product: ProductRow) {
    if (!supabase || !window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
    setBusy(true); setError('');
    const { error: deleteError } = await supabase.from('products').delete().eq('id', product.id);
    if (deleteError) setError('Could not delete this product. It may be referenced by an existing order.');
    else { setNotice('Product deleted.'); await loadData(); }
    setBusy(false);
  }

  return <div className="admin-overlay" role="dialog" aria-modal="true" aria-label="Store administration">
    <section className="admin-panel">
      <header className="admin-header">
        <div><p className="eyebrow">SUPER LOVE BEAUTY SERVICES</p><h2>Store administration</h2></div>
        <button className="icon-button" onClick={onClose} aria-label="Close administration"><X/></button>
      </header>
      {checking ? <p className="admin-message">Checking administrator access…</p> : !signedIn ? <form className="admin-login" onSubmit={signIn}>
        <h3>Owner sign in</h3><p>Use the owner account provisioned in Supabase Auth.</p>
        <label>Email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)}/></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)}/></label>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</button>
      </form> : <>
        <div className="admin-toolbar"><p>Signed in as the store administrator. Product changes are protected by database policies.</p><button className="admin-secondary" onClick={() => void signOut()}><LogOut size={15}/> Sign out</button></div>
        <div className="admin-columns">
          <section className="admin-card"><h3>{editingId ? 'Edit product' : 'Add a product'}</h3>
            <form className="admin-form" onSubmit={saveProduct}>
              <label>Product name<input required value={draft.name} onChange={(e) => setDraft({...draft,name:e.target.value})}/></label>
              <label>Category<select value={draft.category_id} onChange={(e) => setDraft({...draft,category_id:e.target.value})}><option value="">Uncategorised</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>Description<textarea rows={3} value={draft.description} onChange={(e) => setDraft({...draft,description:e.target.value})}/></label>
              <div className="admin-form-row"><label>Price (UGX)<input type="number" min="0" step="1" required value={draft.price_ugx} onChange={(e) => setDraft({...draft,price_ugx:e.target.value})}/></label><label>Stock quantity<input type="number" min="0" step="1" required value={draft.stock_quantity} onChange={(e) => setDraft({...draft,stock_quantity:e.target.value})}/></label></div>
              <label>Product image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void uploadImage(e.target.files?.[0])}/></label>
              {draft.image_url && <img className="admin-image-preview" src={draft.image_url} alt="Product preview"/>}
              <label className="admin-check"><input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({...draft,is_active:e.target.checked})}/> Visible in storefront</label>
              <label className="admin-check"><input type="checkbox" checked={draft.is_featured} onChange={(e) => setDraft({...draft,is_featured:e.target.checked})}/> Mark as featured</label>
              <div className="admin-actions"><button className="primary-button" type="submit" disabled={busy}><Save size={15}/>{editingId ? 'Save changes' : 'Add product'}</button>{editingId && <button type="button" className="admin-secondary" onClick={() => {setEditingId(null);setDraft(emptyDraft);}}>Cancel edit</button>}</div>
            </form>
          </section>
          <section className="admin-card"><h3>Product catalogue <span>({products.length})</span></h3>
            <form className="admin-category-form" onSubmit={addCategory}><input aria-label="New category name" placeholder="New category name" value={categoryName} onChange={(e) => setCategoryName(e.target.value)}/><button className="admin-secondary" type="submit" disabled={busy || !categoryName.trim()}><Plus size={15}/> Add category</button></form>
            {busy && <p className="admin-muted">Saving or loading…</p>}
            <div className="admin-product-list">{products.map((product) => <article className="admin-product" key={product.id}>
              {product.image_url ? <img src={product.image_url} alt=""/> : <div className="admin-product-placeholder"><ImagePlus size={20}/></div>}
              <div className="admin-product-copy"><strong>{product.name}</strong><span>{formatUGX(product.price_ugx)} · Stock {product.stock_quantity}</span><small>{product.is_active ? 'Visible' : 'Hidden'}{product.is_featured ? ' · Featured' : ''}</small></div>
              <button className="admin-icon-button" aria-label={`Edit ${product.name}`} onClick={() => editProduct(product)}><Save size={16}/></button>
              <button className="admin-icon-button danger" aria-label={`Delete ${product.name}`} onClick={() => void deleteProduct(product)}><Trash2 size={16}/></button>
            </article>)}
            {products.length === 0 && !busy && <p className="admin-muted">No products yet. Add a category and your first product to begin.</p>}</div>
          </section>
        </div>
      </>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-notice" role="status">{notice}</p>}
      <footer className="admin-footer"><ArrowLeft size={14}/> Changes save directly to the Supabase catalogue.</footer>
    </section>
  </div>;
}
