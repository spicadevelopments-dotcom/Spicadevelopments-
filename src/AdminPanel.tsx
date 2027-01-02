import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, ImagePlus, LogOut, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { filterFeedback, formatFeedbackDate, feedbackCategoryLabels, type FeedbackRow } from './admin-feedback';
import { formatUGX } from './catalog';
import { parseCatalogueCsv, type CatalogueImportRow } from './admin-catalog-import';
import { supabase } from './lib/supabase';
import { BeautyJournalAdmin } from './BeautyJournal';

type Category = { id: string; name: string; slug: string };
type ProductRow = {
  id: string; name: string; slug: string; category_id: string | null;
  description: string; image_url: string | null; price_ugx: number; compare_at_price_ugx: number | null;
  stock_quantity: number; is_active: boolean; is_featured: boolean;
  manufacturer: string | null; ingredients: string | null; usage_instructions: string | null;
  suitability_notes: string | null; information_source: string | null;
  expected_timeframe: string | null; timeframe_source: string | null;
};
type OrderStatus = 'placed' | 'confirmed' | 'preparing' | 'ready_for_pickup' | 'out_for_delivery' | 'completed' | 'cancelled';
type PaymentStatus = 'unverified' | 'pending_verification' | 'paid' | 'failed' | 'refunded';
type OrderItemRow = { id: string; product_name: string; quantity: number; unit_price_ugx: number; line_total_ugx: number };
type DiscountRow = {
  id: string; code: string; description: string; discount_type: 'percentage' | 'fixed';
  discount_value: number; minimum_order_ugx: number; starts_at: string | null;
  ends_at: string | null; usage_limit: number | null; times_used: number; is_active: boolean;
};
type CampaignRow = { id: string; name: string; description: string; discount_percent: number; starts_at: string; ends_at: string; banner_image_url: string | null; is_active: boolean };
type CampaignDraft = { name: string; description: string; discount_percent: string; starts_at: string; ends_at: string; banner_image_url: string };
const emptyCampaign: CampaignDraft = { name: '', description: '', discount_percent: '15', starts_at: '', ends_at: '', banner_image_url: '' };
type DiscountDraft = {
  code: string; description: string; discount_type: 'percentage' | 'fixed';
  discount_value: string; minimum_order_ugx: string; starts_at: string;
  ends_at: string; usage_limit: string; is_active: boolean;
};
const emptyDiscount: DiscountDraft = {
  code: '', description: '', discount_type: 'percentage', discount_value: '',
  minimum_order_ugx: '0', starts_at: '', ends_at: '', usage_limit: '', is_active: true,
};
type OrderRow = {
  id: string; customer_name: string; customer_phone: string; customer_email: string | null;
  fulfillment_method: 'delivery' | 'pickup'; delivery_address_text: string | null;
  payment_method: string; payment_status: PaymentStatus; order_status: OrderStatus;
  subtotal_ugx: number; discount_ugx: number; total_ugx: number;
  discount_code: string | null; customer_notes: string; created_at: string;
  order_items: OrderItemRow[];
};
type ProductDraft = {
  name: string; category_id: string; description: string; image_url: string;
  price_ugx: string; compare_at_price_ugx: string; stock_quantity: string; is_active: boolean; is_featured: boolean;
  manufacturer: string; ingredients: string; usage_instructions: string; suitability_notes: string; information_source: string;
  expected_timeframe: string; timeframe_source: string;
};
const emptyDraft: ProductDraft = {
  name: '', category_id: '', description: '', image_url: '', price_ugx: '', compare_at_price_ugx: '',
  stock_quantity: '0', is_active: true, is_featured: false,
  manufacturer: '', ingredients: '', usage_instructions: '', suitability_notes: '', information_source: '',
  expected_timeframe: '', timeframe_source: '',
};
const formatKampalaInput = (value: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}T${fields.hour}:${fields.minute}`;
};
const parseKampalaInput = (value: string) => new Date(`${value}:00+03:00`);

const slugify = (value: string) => value.trim().toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function AdminPanel({ onClose, onAuthChange }: { onClose: () => void; onAuthChange: (authenticated: boolean) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoverySession, setRecoverySession] = useState(() => ['recovery', 'invite'].includes(new URLSearchParams(window.location.hash.slice(1)).get('type') ?? ''));
  const [forgotMode, setForgotMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(Boolean(supabase));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(supabase ? '' : 'Connect the Supabase project before using owner tools.');
  const [notice, setNotice] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [discounts, setDiscounts] = useState<DiscountRow[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [campaignNow, setCampaignNow] = useState(0);
  const [campaignDraft, setCampaignDraft] = useState<CampaignDraft>(emptyCampaign);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [feedbacks, setFeedbacks] = useState<FeedbackRow[]>([]);
  const [feedbackSearch, setFeedbackSearch] = useState('');
  const [feedbackCategory, setFeedbackCategory] = useState<'all' | FeedbackRow['category']>('all');
  const [feedbackReplies, setFeedbackReplies] = useState<Record<string, string>>({});
  const visibleFeedback = useMemo(
    () => filterFeedback(feedbacks, feedbackSearch, feedbackCategory),
    [feedbacks, feedbackSearch, feedbackCategory],
  );
  const [discountDraft, setDiscountDraft] = useState<DiscountDraft>(emptyDiscount);
  const [editingDiscountId, setEditingDiscountId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importRows, setImportRows] = useState<CatalogueImportRow[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const refreshClock = () => setCampaignNow(Date.now());
    const timer = window.setInterval(refreshClock, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    setError('');
    try {
      const [categoryResult, productResult, orderResult, discountResult, feedbackResult, campaignResult] = await Promise.all([
        supabase.from('categories').select('id,name,slug').order('sort_order'),
        supabase.from('products').select('id,name,slug,category_id,description,image_url,price_ugx,compare_at_price_ugx,stock_quantity,is_active,is_featured,manufacturer,ingredients,usage_instructions,suitability_notes,information_source,expected_timeframe,timeframe_source').order('created_at', { ascending: false }),
        supabase.from('orders').select('id,customer_name,customer_phone,customer_email,fulfillment_method,delivery_address_text,payment_method,payment_status,order_status,subtotal_ugx,discount_ugx,total_ugx,discount_code,customer_notes,created_at,order_items(id,product_name,quantity,unit_price_ugx,line_total_ugx)').order('created_at', { ascending: false }).limit(100),
        supabase.from('discounts').select('id,code,description,discount_type,discount_value,minimum_order_ugx,starts_at,ends_at,usage_limit,times_used,is_active').order('created_at', { ascending: false }),
        supabase.from('feedback_submissions').select('id,name,email,phone,rating,category,message,submission_type,product_id,status,owner_reply,owner_reply_saved_at,created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('promotion_campaigns').select('id,name,description,discount_percent,starts_at,ends_at,banner_image_url,is_active').order('created_at', { ascending: false }).limit(50),
      ]);
      if (categoryResult.error || productResult.error || orderResult.error || discountResult.error || feedbackResult.error || campaignResult.error) {
        setError('Unable to load store data. Check the administrator permissions and try again.');
      } else {
        setCategories((categoryResult.data ?? []) as Category[]);
        setProducts((productResult.data ?? []) as ProductRow[]);
        setOrders((orderResult.data ?? []) as unknown as OrderRow[]);
        setDiscounts((discountResult.data ?? []) as DiscountRow[]);
        setFeedbacks((feedbackResult.data ?? []) as FeedbackRow[]);
        setCampaigns((campaignResult.data ?? []) as CampaignRow[]);
      }
    } catch {
      setError('A connection problem prevented store data from loading. Please try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const client = supabase;
    if (!client) return () => { active = false; };
    const { data: { subscription } } = client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && new URLSearchParams(window.location.hash.slice(1)).get('type') === 'invite')) {
        setRecoverySession(true);
        setForgotMode(false);
        setNotice('Verify your new password below to finish account recovery.');
      }
    });
    async function checkSession() {
      if (!client) { setChecking(false); return; }
      if (recoverySession) {
        setChecking(false);
        return;
      }
      try {
        const { data, error: authError } = await client.auth.getUser();
        if (!active) return;
        if (authError || !data.user) {
          setChecking(false);
          return;
        }
        if (data.user.app_metadata?.role !== 'admin') {
          await client.auth.signOut();
          if (active) setError('This account does not have owner administrator access.');
          return;
        }
        setSignedIn(true);
        onAuthChange(true);
        await loadData();
      } catch {
        if (active) setError('A connection problem prevented administrator access from being checked.');
      } finally {
        if (active) setChecking(false);
      }
    }
    void checkSession();
    return () => { active = false; subscription.unsubscribe(); };
  }, [loadData, recoverySession, onAuthChange]);

  async function requestPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setError('Supabase is not configured.'); return; }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (resetError) {
        setError('Could not send the reset email. Check the email address and authentication redirect settings, then try again.');
      } else {
        setNotice('If this account exists, a password reset link has been sent to its email address.');
      }
    } catch {
      setError('A connection problem prevented the reset email from being requested. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setError('Supabase is not configured.'); return; }
    if (newPassword.length < 8) { setError('Use a password with at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setError('The passwords do not match.'); return; }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        setError('Your recovery link is invalid or has expired. Request a new reset link.');
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        setError('Password could not be updated. The reset link may have expired; request a new one.');
        return;
      }
      await supabase.auth.signOut();
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      setNewPassword('');
      setConfirmPassword('');
      setRecoverySession(false);
      setForgotMode(false);
      setNotice('Password updated. Sign in with your new password.');
    } catch {
      setError('A connection problem prevented the password from being updated. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setError('Supabase is not configured.'); return; }
    setBusy(true);
    setError('');
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setPassword('');
      if (authError || !data.user) {
        setError('Sign-in failed. Check the email and password, then try again.');
      } else if (data.user.app_metadata?.role !== 'admin') {
        await supabase.auth.signOut();
        setError('This account is not authorised to manage the store.');
      } else {
        setSignedIn(true);
        onAuthChange(true);
        setNotice('Owner access verified.');
        await loadData();
      }
    } catch {
      setPassword('');
      setError('A connection problem prevented sign-in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      if (supabase) await supabase.auth.signOut();
      setSignedIn(false);
      onAuthChange(false);
      setProducts([]);
      setCategories([]);
      setOrders([]);
      setDiscounts([]);
      setFeedbacks([]);
      setFeedbackReplies({});
      setCampaigns([]);
      setCampaignDraft(emptyCampaign);
      setEditingCampaignId(null);
      setFeedbackSearch('');
      setFeedbackCategory('all');
      setDraft(emptyDraft);
      setDiscountDraft(emptyDiscount);
      setEditingId(null);
      setEditingDiscountId(null);
    } catch {
      setError('Sign-out could not be confirmed. Please retry and close this panel only after the session ends.');
    }
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !categoryName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const name = categoryName.trim();
      const { error: insertError } = await supabase.from('categories').insert({ name, slug: slugify(name), sort_order: categories.length });
      if (insertError) setError('Could not add this category. Check whether its name already exists.');
      else { setCategoryName(''); setNotice('Category added.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the category from being saved.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadImage(file?: File) {
    if (!supabase || !file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP image no larger than 5 MB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      const path = `${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) setError('Image upload failed. Confirm your administrator access and try again.');
      else {
        const { data } = supabase.storage.from('product-images').getPublicUrl(path);
        setDraft((current) => ({ ...current, image_url: data.publicUrl }));
        setNotice('Image uploaded.');
      }
    } catch {
      setError('A connection problem prevented the image from uploading.');
    } finally {
      setBusy(false);
    }
  }

  function editProduct(product: ProductRow) {
    setEditingId(product.id);
    setDraft({
      name: product.name, category_id: product.category_id ?? '', description: product.description,
      image_url: product.image_url ?? '', price_ugx: String(product.price_ugx),
      compare_at_price_ugx: product.compare_at_price_ugx === null ? '' : String(product.compare_at_price_ugx),
      stock_quantity: String(product.stock_quantity), is_active: product.is_active, is_featured: product.is_featured,
      manufacturer: product.manufacturer ?? '', ingredients: product.ingredients ?? '',
      usage_instructions: product.usage_instructions ?? '', suitability_notes: product.suitability_notes ?? '',
      information_source: product.information_source ?? '',
      expected_timeframe: product.expected_timeframe ?? '', timeframe_source: product.timeframe_source ?? '',
    });
    setError('');
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const price = Number(draft.price_ugx), stock = Number(draft.stock_quantity);
    const compareAt = draft.compare_at_price_ugx.trim() ? Number(draft.compare_at_price_ugx) : null;
    if (!draft.name.trim() || !Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(stock) || stock < 0
      || (compareAt !== null && (!Number.isSafeInteger(compareAt) || compareAt <= price))) {
      setError('Enter a product name, a valid whole-number UGX price and a stock quantity of zero or more.');
      return;
    }
    const slug = slugify(draft.name);
    if (!slug) {
      setError('Use a product name containing letters or numbers.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const values = {
        name: draft.name.trim(), slug, category_id: draft.category_id || null,
        description: draft.description.trim(), image_url: draft.image_url.trim() || null,
        price_ugx: price, compare_at_price_ugx: compareAt, stock_quantity: stock, is_active: draft.is_active, is_featured: draft.is_featured,
        manufacturer: draft.manufacturer.trim() || null, ingredients: draft.ingredients.trim() || null,
        usage_instructions: draft.usage_instructions.trim() || null, suitability_notes: draft.suitability_notes.trim() || null,
        information_source: draft.information_source.trim() || null,
        expected_timeframe: draft.expected_timeframe.trim() || null,
        timeframe_source: draft.timeframe_source.trim() || null,
      };
      const result = editingId
        ? await supabase.from('products').update(values).eq('id', editingId)
        : await supabase.from('products').insert(values);
      if (result.error) setError('Could not save the product. Check for a duplicate product name or try again.');
      else { setDraft(emptyDraft); setEditingId(null); setNotice(editingId ? 'Product updated.' : 'Product added.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the product from being saved.');
    } finally {
      setBusy(false);
    }
  }

  async function previewCatalogueFile(file?: File) {
    if (!file) return;
    setError('');
    setNotice('');
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 2 * 1024 * 1024) {
      setError('Choose a CSV file no larger than 2 MB.');
      setImportRows([]);
      setImportFileName('');
      return;
    }
    try {
      const parsed = parseCatalogueCsv(await file.text());
      const knownCategories = new Map(categories.map((item) => [item.name.trim().toLowerCase(), item.id]));
      const existingSlugs = new Set(products.map((item) => item.slug));
      const seen = new Set<string>();
      const rows = parsed.map((row) => {
        const categoryId = row.category.trim() ? knownCategories.get(row.category.trim().toLowerCase()) : null;
        const slug = slugify(row.name);
        const errors = [...row.errors];
        if (row.category.trim() && !categoryId) errors.push('Category does not match an existing category.');
        if (slug && existingSlugs.has(slug)) errors.push('Product already exists in the catalogue.');
        if (slug && seen.has(slug)) errors.push('Duplicate product name in this CSV.');
        if (slug) seen.add(slug);
        return { ...row, categoryId: categoryId ?? null, errors };
      });
      setImportRows(rows);
      setImportFileName(file.name);
      if (rows.length === 0) setError('The CSV contains no product rows.');
    } catch {
      setError('The CSV could not be read. Check its encoding and try again.');
      setImportRows([]);
      setImportFileName('');
    }
  }

  async function importCatalogue() {
    if (!supabase || importing) return;
    const validRows = importRows.filter((row) => row.errors.length === 0);
    if (validRows.length === 0) { setError('There are no valid rows to import.'); return; }
    if (!window.confirm(`Add ${validRows.length} new product(s) from “${importFileName}”? Existing products will not be changed.`)) return;
    setImporting(true);
    setError('');
    setNotice('');
    let imported = 0;
    const failures: string[] = [];
    try {
      for (const row of validRows) {
        const result = await supabase.from('products').insert({
          name: row.name.trim(), slug: slugify(row.name), category_id: row.categoryId,
          description: row.description.trim(), image_url: row.image_url.trim() || null,
          price_ugx: row.price_ugx, compare_at_price_ugx: row.compare_at_price_ugx,
          stock_quantity: row.stock_quantity, is_active: row.is_active, is_featured: row.is_featured,
          manufacturer: row.manufacturer.trim() || null, ingredients: row.ingredients.trim() || null,
          usage_instructions: row.usage_instructions.trim() || null,
          suitability_notes: row.suitability_notes.trim() || null,
          information_source: row.information_source.trim() || null,
          expected_timeframe: row.expected_timeframe.trim() || null,
          timeframe_source: row.timeframe_source.trim() || null,
        });
        if (result.error) failures.push(`${row.name}: database rejected this row.`);
        else imported += 1;
      }
      if (imported > 0) {
        setNotice(`Imported ${imported} product(s).${failures.length ? ` ${failures.length} row(s) failed; see the error summary.` : ''}`);
        await loadData();
      }
      if (failures.length) setError(failures.join(' '));
      if (failures.length === 0) {
        setImportRows([]);
        setImportFileName('');
      }
    } catch {
      setError(`Import stopped after ${imported} product(s). Some rows may have been added; review the catalogue before retrying.`);
    } finally {
      setImporting(false);
    }
  }


  async function updateCustomerCare(feedback: FeedbackRow, values: { status?: FeedbackRow['status']; owner_reply?: string }) {
    if (!supabase) return;
    setBusy(true);
    setError('');
    try {
      const update = {
        ...values,
        ...(values.owner_reply !== undefined ? { owner_reply_saved_at: values.owner_reply.trim() ? new Date().toISOString() : null } : {}),
      };
      const { error: updateError } = await supabase.from('feedback_submissions').update(update).eq('id', feedback.id);
      if (updateError) setError('Could not update this customer message. Check administrator access and try again.');
      else { setNotice('Customer message updated.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the customer message from being updated.');
    } finally {
      setBusy(false);
    }
  }

  function downloadCatalogueTemplate() {
    const header = 'name,category,description,image_url,price_ugx,compare_at_price_ugx,stock_quantity,is_active,is_featured,manufacturer,ingredients,usage_instructions,suitability_notes,information_source,expected_timeframe,timeframe_source';
    const example = 'Example product,Skincare,Short factual description,,25000,,0,true,false,,,,,';
    const blob = new Blob([`\\uFEFF${header}\\n${example}\\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'super-love-beauty-catalogue-template.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function deleteProduct(product: ProductRow) {
    if (!supabase || !window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
    setBusy(true);
    setError('');
    try {
      const { error: deleteError } = await supabase.from('products').delete().eq('id', product.id);
      if (deleteError) setError('Could not delete this product. It may be referenced by an existing order.');
      else { setNotice('Product deleted.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the product from being deleted.');
    } finally {
      setBusy(false);
    }
  }


  function editDiscount(discount: DiscountRow) {
    const toLocalInput = (value: string | null) => { if (!value) return ''; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
    setEditingDiscountId(discount.id);
    setDiscountDraft({
      code: discount.code, description: discount.description, discount_type: discount.discount_type,
      discount_value: String(discount.discount_value), minimum_order_ugx: String(discount.minimum_order_ugx),
      starts_at: toLocalInput(discount.starts_at), ends_at: toLocalInput(discount.ends_at),
      usage_limit: discount.usage_limit === null ? '' : String(discount.usage_limit), is_active: discount.is_active,
    });
    setError('');
  }

  async function saveDiscount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const code = discountDraft.code.trim().toUpperCase();
    const value = Number(discountDraft.discount_value);
    const minimum = Number(discountDraft.minimum_order_ugx);
    const limit = discountDraft.usage_limit.trim() ? Number(discountDraft.usage_limit) : null;
    const startsAt = discountDraft.starts_at ? new Date(discountDraft.starts_at) : null;
    const endsAt = discountDraft.ends_at ? new Date(discountDraft.ends_at) : null;
    if (!/^[A-Z0-9_-]{3,64}$/.test(code) || !discountDraft.description.trim()
      || !Number.isSafeInteger(value) || value < 1
      || (discountDraft.discount_type === 'percentage' && value > 100)
      || !Number.isSafeInteger(minimum) || minimum < 0
      || (limit !== null && (!Number.isSafeInteger(limit) || limit < 1))
      || (startsAt && Number.isNaN(startsAt.getTime()))
      || (endsAt && Number.isNaN(endsAt.getTime()))
      || (startsAt && endsAt && endsAt <= startsAt)) {
      setError('Check the discount code, description, whole-number values and date range. Percentage discounts must be between 1 and 100.');
      return;
    }
    setBusy(true); setError('');
    try {
      const values = {
        code, description: discountDraft.description.trim(), discount_type: discountDraft.discount_type,
        discount_value: value, minimum_order_ugx: minimum,
        starts_at: startsAt?.toISOString() ?? null, ends_at: endsAt?.toISOString() ?? null,
        usage_limit: limit, is_active: discountDraft.is_active,
      };
      const result = editingDiscountId
        ? await supabase.from('discounts').update(values).eq('id', editingDiscountId)
        : await supabase.from('discounts').insert(values);
      if (result.error) {
        setError('Could not save this discount. Check whether the code already exists or its usage limit is valid.');
        return;
      }
      setDiscountDraft(emptyDiscount); setEditingDiscountId(null);
      setNotice(editingDiscountId ? 'Discount updated.' : 'Discount created.');
      await loadData();
    } catch {
      setError('A connection problem prevented the discount from being saved. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleDiscount(discount: DiscountRow) {
    if (!supabase) return;
    setBusy(true); setError('');
    try {
      const { error: updateError } = await supabase.from('discounts').update({ is_active: !discount.is_active }).eq('id', discount.id);
      if (updateError) setError('Could not update this discount. Please refresh and try again.');
      else { setNotice(discount.is_active ? 'Discount deactivated.' : 'Discount activated.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the discount from being updated.');
    } finally {
      setBusy(false);
    }
  }

  function editCampaign(campaign: CampaignRow) {
    setEditingCampaignId(campaign.id);
    setCampaignDraft({ name: campaign.name, description: campaign.description, discount_percent: String(campaign.discount_percent), starts_at: formatKampalaInput(campaign.starts_at), ends_at: formatKampalaInput(campaign.ends_at), banner_image_url: campaign.banner_image_url ?? '' });
    setError('');
  }

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const percent = Number(campaignDraft.discount_percent);
    const start = parseKampalaInput(campaignDraft.starts_at);
    const end = parseKampalaInput(campaignDraft.ends_at);
    if (campaignDraft.name.trim().length < 3 || !Number.isInteger(percent) || percent < 1 || percent > 90 || !campaignDraft.starts_at || !campaignDraft.ends_at || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      setError('Enter a campaign name, a discount from 1–90%, and a valid start and end time.');
      return;
    }
    const overlaps = campaigns.some((campaign) => campaign.is_active && campaign.id !== editingCampaignId
      && start.getTime() < new Date(campaign.ends_at).getTime()
      && end.getTime() > new Date(campaign.starts_at).getTime());
    if (overlaps) { setError('This campaign overlaps another active or scheduled campaign. Pause or reschedule the other campaign first.'); return; }
    setBusy(true); setError('');
    try {
      const values = { name: campaignDraft.name.trim(), description: campaignDraft.description.trim(), discount_percent: percent, starts_at: start.toISOString(), ends_at: end.toISOString(), banner_image_url: campaignDraft.banner_image_url.trim() || null, is_active: true };
      const result = editingCampaignId ? await supabase.from('promotion_campaigns').update(values).eq('id', editingCampaignId) : await supabase.from('promotion_campaigns').insert(values);
      if (result.error) { setError('Could not save the campaign. Check the dates and administrator permissions.'); return; }
      setCampaignDraft(emptyCampaign); setEditingCampaignId(null); setNotice(editingCampaignId ? 'Campaign updated.' : 'Campaign scheduled.');
      await loadData();
    } catch { setError('A connection problem prevented the campaign from being saved.'); }
    finally { setBusy(false); }
  }

  async function toggleCampaign(campaign: CampaignRow) {
    if (!supabase) return;
    if (!campaign.is_active) {
      const overlaps = campaigns.some((other) => other.id !== campaign.id && other.is_active
        && new Date(campaign.starts_at).getTime() < new Date(other.ends_at).getTime()
        && new Date(campaign.ends_at).getTime() > new Date(other.starts_at).getTime());
      if (overlaps) { setError('This campaign overlaps another active or scheduled campaign. Pause or reschedule the other campaign first.'); return; }
    }
    setBusy(true); setError('');
    try {
      const { error: updateError } = await supabase.from('promotion_campaigns').update({ is_active: !campaign.is_active }).eq('id', campaign.id);
      if (updateError) setError('Could not update the campaign.');
      else { setNotice(campaign.is_active ? 'Campaign paused.' : 'Campaign activated.'); await loadData(); }
    } catch { setError('A connection problem prevented the campaign from being updated.'); }
    finally { setBusy(false); }
  }

  async function updateOrderStatus(order: OrderRow, status: OrderStatus) {
    if (!supabase) return;
    if (status === 'cancelled' && !window.confirm('Cancel this order? Its reserved stock will be returned to inventory.')) return;
    setBusy(true);
    setError('');
    try {
      const { error: updateError } = await supabase.from('orders').update({ order_status: status }).eq('id', order.id);
      if (updateError) setError('Could not update this order. Refresh and try again.');
      else { setNotice(status === 'cancelled' ? 'Order cancelled and stock restored.' : 'Order status updated.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the order status from being updated.');
    } finally {
      setBusy(false);
    }
  }

  async function updatePaymentStatus(order: OrderRow, status: PaymentStatus) {
    if (!supabase) return;
    if (status === 'paid' && !window.confirm('Confirm that the payment has actually been received?')) return;
    setBusy(true);
    setError('');
    try {
      const { error: updateError } = await supabase.from('orders').update({ payment_status: status }).eq('id', order.id);
      if (updateError) setError('Could not update payment status. Refresh and try again.');
      else { setNotice(status === 'paid' ? 'Payment marked as verified.' : 'Payment status updated.'); await loadData(); }
    } catch {
      setError('A connection problem prevented the payment status from being updated.');
    } finally {
      setBusy(false);
    }
  }


  return <div className="admin-overlay" role="dialog" aria-modal="true" aria-label="Store administration">
    <section className="admin-panel">
      <header className="admin-header">
        <div><p className="eyebrow">SUPER LOVE BEAUTY SERVICES</p><h2>Store administration</h2></div>
        <button className="icon-button" onClick={onClose} aria-label="Close administration"><X/></button>
      </header>
      {checking ? <p className="admin-message">Checking administrator access…</p> : recoverySession ? <form className="admin-login" onSubmit={saveNewPassword}>
        <h3>Set your owner password</h3><p>Create a private password for your owner account. No password is preconfigured.</p>
        <label>New password<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)}/></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}/></label>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
      </form> : !signedIn ? (forgotMode ? <form className="admin-login" onSubmit={requestPasswordReset}>
        <h3>Reset your password</h3><p>Enter your owner account email and we’ll send a secure reset link if the account exists.</p>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)}/></label>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        <button className="admin-secondary" type="button" disabled={busy} onClick={() => { setForgotMode(false); setError(''); setNotice(''); }}>Back to sign in</button>
      </form> : <form className="admin-login" onSubmit={signIn}>
        <h3>Owner sign in</h3><p>Sign in with the business owner account. First-time owners should open their secure invitation link to create a password.</p>
        <label>Email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)}/></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)}/></label>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</button>
        <button className="admin-secondary" type="button" disabled={busy} onClick={() => { setForgotMode(true); setError(''); setNotice(''); }}>Forgot password?</button>
      </form>) : <>
        <div className="admin-toolbar"><p>Signed in as the store administrator. Product changes are protected by database policies.</p><button className="admin-secondary" onClick={() => void signOut()}><LogOut size={15}/> Sign out</button></div>
        <div className="admin-columns">
          <section className="admin-card"><h3>{editingId ? 'Edit product' : 'Add a product'}</h3>
            <form className="admin-form" onSubmit={saveProduct}>
              <label>Product name<input required value={draft.name} onChange={(e) => setDraft({...draft,name:e.target.value})}/></label>
              <label>Category<select value={draft.category_id} onChange={(e) => setDraft({...draft,category_id:e.target.value})}><option value="">Uncategorised</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>Description<textarea rows={3} value={draft.description} onChange={(e) => setDraft({...draft,description:e.target.value})}/></label>
              <div className="admin-product-info-fields">
                <p className="admin-muted">Optional product transparency details. Enter information exactly as shown on the product label or in verified manufacturer material. Leave fields blank if you cannot verify them.</p>
                <label>Manufacturer / brand<input maxLength={160} value={draft.manufacturer} onChange={(e) => setDraft({...draft,manufacturer:e.target.value})} placeholder="As printed on the product"/></label>
                <label>Ingredients<textarea rows={3} maxLength={4000} value={draft.ingredients} onChange={(e) => setDraft({...draft,ingredients:e.target.value})} placeholder="Copy the ingredient list from the label"/></label>
                <label>Manufacturer usage directions<textarea rows={3} maxLength={3000} value={draft.usage_instructions} onChange={(e) => setDraft({...draft,usage_instructions:e.target.value})} placeholder="Use only the directions supplied with the product"/></label>
                <label>Suitability / precautions from the label<textarea rows={3} maxLength={3000} value={draft.suitability_notes} onChange={(e) => setDraft({...draft,suitability_notes:e.target.value})} placeholder="Include only documented warnings or suitability information"/></label>
                <label>Information source<input maxLength={500} value={draft.information_source} onChange={(e) => setDraft({...draft,information_source:e.target.value})} placeholder="Product label, manufacturer leaflet or official website"/></label>
                <label>Expected timeframe (optional)<textarea rows={2} maxLength={500} value={draft.expected_timeframe} onChange={(e) => setDraft({...draft,expected_timeframe:e.target.value})} placeholder="Only a documented timeframe from a reliable product-specific source"/></label>
                <label>Timeframe evidence source<input maxLength={500} value={draft.timeframe_source} onChange={(e) => setDraft({...draft,timeframe_source:e.target.value})} placeholder="Exact manufacturer or credible evidence source"/></label>
                <p className="admin-muted">Do not promise a result or enter a timeframe based on guesswork, testimonials or general assumptions. The timeframe is shown to customers only when its source is also provided.</p>
              </div>
              <div className="admin-form-row"><label>Price (UGX)<input type="number" min="0" step="1" required value={draft.price_ugx} onChange={(e) => setDraft({...draft,price_ugx:e.target.value})}/></label><label>Original price (optional)<input type="number" min="1" step="1" value={draft.compare_at_price_ugx} onChange={(e) => setDraft({...draft,compare_at_price_ugx:e.target.value})}/></label></div>
              <p className="admin-muted">For a package or gift set, add it as its own product with its package price and package stock. The original price can show the value customers save.</p>
              <div className="admin-form-row"><label>Stock quantity<input type="number" min="0" step="1" required value={draft.stock_quantity} onChange={(e) => setDraft({...draft,stock_quantity:e.target.value})}/></label></div>
              <label>Product image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void uploadImage(e.target.files?.[0])}/></label>
              {draft.image_url && <img className="admin-image-preview" src={draft.image_url} alt="Product preview"/>}
              <label className="admin-check"><input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({...draft,is_active:e.target.checked})}/> Visible in storefront</label>
              <label className="admin-check"><input type="checkbox" checked={draft.is_featured} onChange={(e) => setDraft({...draft,is_featured:e.target.checked})}/> Mark as featured</label>
              <div className="admin-actions"><button className="primary-button" type="submit" disabled={busy}><Save size={15}/>{editingId ? 'Save changes' : 'Add product'}</button>{editingId && <button type="button" className="admin-secondary" onClick={() => {setEditingId(null);setDraft(emptyDraft);}}>Cancel edit</button>}</div>
            </form>
          </section>
          <section className="admin-card"><h3>Product catalogue <span>({products.length})</span></h3>
            <div className="catalogue-import">
              <div><h4>Import products from CSV</h4><p className="admin-muted">Use the template columns. Categories must already exist. Blank optional fields stay blank; product images can use public HTTPS URLs.</p></div>
              <button className="admin-secondary" type="button" onClick={downloadCatalogueTemplate}>Download CSV template</button>
              <label>Choose catalogue CSV<input type="file" accept=".csv,text/csv" disabled={busy || importing} onChange={(event) => void previewCatalogueFile(event.target.files?.[0])}/></label>
              {importFileName && <p className="admin-muted">Preview: {importFileName} · {importRows.length} row(s) · {importRows.filter((row) => row.errors.length === 0).length} ready</p>}
              {importRows.length > 0 && <div className="catalogue-import-preview">
                {importRows.slice(0, 30).map((row, index) => <div className="catalogue-import-row" key={`${row.name}-${index}`}>
                  <strong>{index + 1}. {row.name || 'Unnamed product'}</strong><span>{row.errors.length ? row.errors.join(' ') : `${formatUGX(row.price_ugx)} · Stock ${row.stock_quantity} · Ready`}</span>
                </div>)}
                {importRows.length > 30 && <p className="admin-muted">Showing first 30 rows; all {importRows.length} rows will be checked.</p>}
              </div>}
              {importRows.length > 0 && <div className="admin-actions"><button className="primary-button" type="button" disabled={importing || importRows.every((row) => row.errors.length > 0)} onClick={() => void importCatalogue()}>{importing ? 'Importing…' : `Import ${importRows.filter((row) => row.errors.length === 0).length} valid product(s)`}</button><button className="admin-secondary" type="button" disabled={importing} onClick={() => { setImportRows([]); setImportFileName(''); }}>Clear preview</button></div>}
            </div>
            <form className="admin-category-form" onSubmit={addCategory}><input aria-label="New category name" placeholder="New category name" value={categoryName} onChange={(e) => setCategoryName(e.target.value)}/><button className="admin-secondary" type="submit" disabled={busy || !categoryName.trim()}><Plus size={15}/> Add category</button></form>
            {busy && <p className="admin-muted">Saving or loading…</p>}
            <div className="admin-product-list">{products.map((product) => <article className="admin-product" key={product.id}>
              {product.image_url ? <img src={product.image_url} alt=""/> : <div className="admin-product-placeholder"><ImagePlus size={20}/></div>}
              <div className="admin-product-copy"><strong>{product.name}</strong><span>{formatUGX(product.price_ugx)}{product.compare_at_price_ugx ? ` · Was ${formatUGX(product.compare_at_price_ugx)}` : ''} · Stock {product.stock_quantity}</span><small>{product.is_active ? 'Visible' : 'Hidden'}{product.is_featured ? ' · Featured' : ''}</small></div>
              <button className="admin-icon-button" aria-label={`Edit ${product.name}`} onClick={() => editProduct(product)}><Save size={16}/></button>
              <button className="admin-icon-button danger" aria-label={`Delete ${product.name}`} onClick={() => void deleteProduct(product)}><Trash2 size={16}/></button>
            </article>)}
            {products.length === 0 && !busy && <p className="admin-muted">No products yet. Add a category and your first product to begin.</p>}</div>
          </section>
        </div>

        <BeautyJournalAdmin />
        <section className="admin-card admin-campaign-card">
          <div className="admin-orders-heading"><div><h3>{editingCampaignId ? 'Edit campaign' : 'Promotions & campaigns'} <span>({campaigns.length})</span></h3><p>Schedule storewide percentage promotions. Customers see discounted prices and a live countdown during the campaign.</p></div></div>
          <form className="admin-form admin-discount-form" onSubmit={saveCampaign}>
            <label>Campaign name<input required minLength={3} maxLength={100} value={campaignDraft.name} onChange={(event) => setCampaignDraft({...campaignDraft, name: event.target.value})} placeholder="Black Thursday, Layisi Week, Christmas Bonanza"/></label>
            <label>Campaign message<input maxLength={500} value={campaignDraft.description} onChange={(event) => setCampaignDraft({...campaignDraft, description: event.target.value})} placeholder="A little more love, for less."/></label>
            <label>Storewide discount (%)<input type="number" min="1" max="90" step="1" required value={campaignDraft.discount_percent} onChange={(event) => setCampaignDraft({...campaignDraft, discount_percent: event.target.value})}/></label>
            <div className="admin-form-row">
              <label>Starts (Kampala time)<input type="datetime-local" required value={campaignDraft.starts_at} onChange={(event) => setCampaignDraft({...campaignDraft, starts_at: event.target.value})}/></label>
              <label>Ends (Kampala time)<input type="datetime-local" required value={campaignDraft.ends_at} onChange={(event) => setCampaignDraft({...campaignDraft, ends_at: event.target.value})}/></label>
            </div>
            <label>Campaign banner image URL (optional)<input type="url" maxLength={2000} value={campaignDraft.banner_image_url} onChange={(event) => setCampaignDraft({...campaignDraft, banner_image_url: event.target.value})} placeholder="https://…"/></label>
            <div className="admin-actions"><button className="primary-button" type="submit" disabled={busy}><Save size={15}/>{editingCampaignId ? 'Save campaign' : 'Schedule campaign'}</button>{editingCampaignId && <button type="button" className="admin-secondary" onClick={() => { setEditingCampaignId(null); setCampaignDraft(emptyCampaign); }}>Cancel edit</button>}</div>
          </form>
          <div className="admin-discount-list">{campaigns.map((campaign) => {
            const start = new Date(campaign.starts_at).getTime(), end = new Date(campaign.ends_at).getTime();
            const status = !campaign.is_active ? 'Paused' : campaignNow < start ? 'Scheduled' : campaignNow < end ? 'Live' : 'Ended';
            return <article className="admin-discount" key={campaign.id}><div className="admin-discount-copy"><strong>{campaign.name}</strong><span>{campaign.discount_percent}% off storewide</span><small>{new Date(campaign.starts_at).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' })} – {new Date(campaign.ends_at).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' })} · {status}</small></div><button className="admin-secondary" type="button" disabled={busy} onClick={() => editCampaign(campaign)}>Edit</button><button className="admin-secondary" type="button" disabled={busy} onClick={() => void toggleCampaign(campaign)}>{campaign.is_active ? 'Pause' : 'Activate'}</button></article>;
          })}{campaigns.length === 0 && <p className="admin-muted">No campaigns yet. Schedule the first promotion above.</p>}</div>
        </section>

        <section className="admin-card admin-discounts-card">
          <div className="admin-orders-heading"><div><h3>{editingDiscountId ? 'Edit discount' : 'Discounts'} <span>({discounts.length})</span></h3><p>Discounts are checked and applied transactionally at checkout.</p></div></div>
          <form className="admin-form admin-discount-form" onSubmit={saveDiscount}>
            <div className="admin-form-row">
              <label>Discount code<input required maxLength={64} value={discountDraft.code} onChange={(event) => setDiscountDraft({...discountDraft, code: event.target.value.toUpperCase()})} placeholder="E.G. LOVE10"/></label>
              <label>Discount type<select value={discountDraft.discount_type} onChange={(event) => setDiscountDraft({...discountDraft, discount_type: event.target.value as 'percentage' | 'fixed'})}><option value="percentage">Percentage (%)</option><option value="fixed">Fixed amount (UGX)</option></select></label>
            </div>
            <label>Description<input required maxLength={200} value={discountDraft.description} onChange={(event) => setDiscountDraft({...discountDraft, description: event.target.value})}/></label>
            <div className="admin-form-row">
              <label>{discountDraft.discount_type === 'percentage' ? 'Discount (%)' : 'Discount (UGX)'}<input type="number" min="1" max={discountDraft.discount_type === 'percentage' ? '100' : undefined} step="1" required value={discountDraft.discount_value} onChange={(event) => setDiscountDraft({...discountDraft, discount_value: event.target.value})}/></label>
              <label>Minimum order (UGX)<input type="number" min="0" step="1" required value={discountDraft.minimum_order_ugx} onChange={(event) => setDiscountDraft({...discountDraft, minimum_order_ugx: event.target.value})}/></label>
            </div>
            <div className="admin-form-row">
              <label>Starts (optional)<input type="datetime-local" value={discountDraft.starts_at} onChange={(event) => setDiscountDraft({...discountDraft, starts_at: event.target.value})}/></label>
              <label>Ends (optional)<input type="datetime-local" value={discountDraft.ends_at} onChange={(event) => setDiscountDraft({...discountDraft, ends_at: event.target.value})}/></label>
            </div>
            <label>Maximum uses (blank = unlimited)<input type="number" min="1" step="1" value={discountDraft.usage_limit} onChange={(event) => setDiscountDraft({...discountDraft, usage_limit: event.target.value})}/></label>
            <label className="admin-check"><input type="checkbox" checked={discountDraft.is_active} onChange={(event) => setDiscountDraft({...discountDraft, is_active: event.target.checked})}/> Active at checkout</label>
            <div className="admin-actions"><button className="primary-button" type="submit" disabled={busy}><Save size={15}/>{editingDiscountId ? 'Save discount' : 'Create discount'}</button>{editingDiscountId && <button type="button" className="admin-secondary" onClick={() => {setEditingDiscountId(null);setDiscountDraft(emptyDiscount);}}>Cancel edit</button>}</div>
          </form>
          <div className="admin-discount-list">{discounts.map((discount) => <article className="admin-discount" key={discount.id}>
            <div className="admin-discount-copy"><strong>{discount.code}</strong><span>{discount.discount_type === 'percentage' ? `${discount.discount_value}% off` : `${formatUGX(discount.discount_value)} off`} · Minimum {formatUGX(discount.minimum_order_ugx)}</span><small>{discount.times_used} used{discount.usage_limit === null ? ' · Unlimited uses' : ` / ${discount.usage_limit} uses`} · {discount.is_active ? 'Active' : 'Inactive'}</small></div>
            <button className="admin-secondary" type="button" disabled={busy} onClick={() => editDiscount(discount)}>Edit</button>
            <button className="admin-secondary" type="button" disabled={busy} onClick={() => void toggleDiscount(discount)}>{discount.is_active ? 'Deactivate' : 'Activate'}</button>
          </article>)}
          {discounts.length === 0 && <p className="admin-muted">No discounts yet. Create a code to offer customers a promotion.</p>}</div>
        </section>
        <section className="admin-card admin-orders-card">
          <div className="admin-orders-heading"><div><h3>Customer orders <span>({orders.length})</span></h3><p>Latest 100 orders. Verify payment only after confirming receipt.</p></div></div>
          {orders.length === 0 ? <p className="admin-muted">No customer orders have been placed yet.</p> : <div className="admin-order-list">
            {orders.map((order) => <article className="admin-order" key={order.id}>
              <div className="admin-order-top">
                <div><strong>Order {order.id.slice(0, 8).toUpperCase()}</strong><small>{new Date(order.created_at).toLocaleString()}</small></div>
                <strong>{formatUGX(order.total_ugx)}</strong>
              </div>
              <div className="admin-order-customer"><strong>{order.customer_name}</strong><span>{order.customer_phone}{order.customer_email ? ` · ${order.customer_email}` : ''}</span></div>
              <div className="admin-order-items">{order.order_items.map((item) => <div key={item.id}><span>{item.product_name} × {item.quantity}</span><strong>{formatUGX(item.line_total_ugx)}</strong></div>)}</div>
              <div className="admin-order-meta">
                <span>{order.fulfillment_method === 'delivery' ? 'Delivery' : 'Shop pickup'} · {order.payment_method.replaceAll('_', ' ')}</span>
                {order.fulfillment_method === 'delivery' && order.delivery_address_text && <span>{order.delivery_address_text}</span>}
                {order.discount_code && <span>Discount {order.discount_code} · −{formatUGX(order.discount_ugx)}</span>}
                {order.customer_notes && <span>Note: {order.customer_notes}</span>}
              </div>
              <div className="admin-order-controls">
                <label>Order status<select disabled={busy || order.order_status === 'cancelled'} value={order.order_status} onChange={(event) => void updateOrderStatus(order, event.target.value as OrderStatus)}>
                  <option value="placed">Placed</option><option value="confirmed">Confirmed</option><option value="preparing">Preparing</option><option value="ready_for_pickup">Ready for pickup</option><option value="out_for_delivery">Out for delivery</option><option value="completed">Completed</option><option value="cancelled" disabled={order.order_status === 'completed'}>Cancelled</option>
                </select></label>
                <label>Payment status<select disabled={busy} value={order.payment_status} onChange={(event) => void updatePaymentStatus(order, event.target.value as PaymentStatus)}>
                  <option value="unverified">Unverified</option><option value="pending_verification">Pending verification</option><option value="paid">Paid — verified</option><option value="failed">Failed</option><option value="refunded">Refunded</option>
                </select></label>
              </div>
            </article>)}
          </div>}
        </section>
        <section className="admin-card admin-feedback-card">
          <div className="admin-orders-heading">
            <div><h3>Customer care inbox <span>({feedbacks.length})</span></h3><p>Private questions, product comments and general feedback. Messages are visible only to authorised administrators.</p></div>
            <button className="admin-secondary" type="button" disabled={busy} onClick={() => void loadData()}><RefreshCw size={14}/> Refresh</button>
          </div>
          <div className="admin-feedback-filters">
            <label>Search feedback<input type="search" value={feedbackSearch} onChange={(event) => setFeedbackSearch(event.target.value)} placeholder="Search names, email or messages"/></label>
            <label>Category<select value={feedbackCategory} onChange={(event) => setFeedbackCategory(event.target.value as 'all' | FeedbackRow['category'])}>
              <option value="all">All categories</option>
              {Object.entries(feedbackCategoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
          </div>
          {visibleFeedback.length === 0 ? <p className="admin-muted">{feedbacks.length === 0 ? 'No customer feedback has been submitted yet.' : 'No feedback matches this search and category.'}</p> : <div className="admin-feedback-list">
            {visibleFeedback.map((feedback) => <article className="admin-feedback-item" key={feedback.id}>
              <div className="admin-feedback-top"><div><strong>{feedback.name?.trim() || 'Anonymous customer'}</strong><small>{feedback.email || 'No email provided'} · {formatFeedbackDate(feedback.created_at)}</small></div><span className="admin-feedback-rating" aria-label={`${feedback.rating} out of 5 stars`}>★ {feedback.rating}/5</span></div>
              <span className="admin-feedback-category">{feedback.submission_type === 'private_question' ? 'Private question' : feedback.submission_type === 'product_comment' ? 'Product comment' : feedbackCategoryLabels[feedback.category]}</span>
              {feedback.product_id && <small>Product: {products.find((item) => item.id === feedback.product_id)?.name ?? 'Product no longer available'}</small>}
              <small>Message status: {feedback.status ?? 'new'}</small>
              <p>{feedback.message}</p>
              {feedback.phone && <small>Phone: {feedback.phone}</small>}
              <label className="admin-feedback-reply">Owner reply (saved privately)
                <textarea rows={3} maxLength={2000} value={feedbackReplies[feedback.id] ?? feedback.owner_reply ?? ''} onChange={(event) => setFeedbackReplies((current) => ({ ...current, [feedback.id]: event.target.value }))} placeholder="Write a helpful response. This is not sent automatically." />
              </label>
              <div className="admin-feedback-actions">
                <label>Status<select value={feedback.status ?? 'new'} disabled={busy} onChange={(event) => void updateCustomerCare(feedback, { status: event.target.value as FeedbackRow['status'] })}>
                  <option value="new">New</option><option value="in_review">In review</option><option value="answered">Answered</option><option value="resolved">Resolved</option>
                </select></label>
                <button className="admin-secondary" type="button" disabled={busy} onClick={() => void updateCustomerCare(feedback, { owner_reply: feedbackReplies[feedback.id] ?? feedback.owner_reply ?? '' })}>Save reply</button>
                {feedback.email && <a className="admin-secondary" href={'mailto:' + feedback.email + '?subject=' + encodeURIComponent('Super Love Beauty — response to your message') + '&body=' + encodeURIComponent(feedbackReplies[feedback.id] ?? feedback.owner_reply ?? '')}>Open email</a>}
                {feedback.phone && <a className="admin-secondary" href={'https://wa.me/' + feedback.phone.replace(/[^0-9]/g, '') + '?text=' + encodeURIComponent(feedbackReplies[feedback.id] ?? feedback.owner_reply ?? '')} target="_blank" rel="noreferrer">Open WhatsApp</a>}
              </div>
            </article>)}
          </div>}
        </section>
      </>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-notice" role="status">{notice}</p>}
      <footer className="admin-footer"><ArrowLeft size={14}/> Store data is protected by Supabase administrator policies.</footer>
    </section>
  </div>;
}
