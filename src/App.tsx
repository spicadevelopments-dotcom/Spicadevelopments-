import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, Heart, MapPin, Menu, MessageCircle, Minus, Navigation, Phone, Plus, Search, ShoppingBag, Sparkles, X } from 'lucide-react';
import { formatUGX, products as demoProducts, type Product } from './catalog';
import { fetchActiveProducts } from './lib/products';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import AdminPanel from './AdminPanel';
import Checkout from './Checkout';
import OrderLookup from './OrderLookup';
import { clampProductQuantity, MAX_CART_LINES, MAX_PRODUCT_QUANTITY } from './cart';
import Feedback from './Feedback';
import CustomerCare from './CustomerCare';
import PromotionBanner from './PromotionBanner';
import { BeautyJournal, type BeautyArticle } from './BeautyJournal';
import { getProductAvailability } from './product-availability';
import './showcase.css';

type CartLine = { product: Product; quantity: number };
const demoCategories = ['All products', 'Skincare', 'Makeup', 'Body care', 'Accessories'];

export default function App() {
  const [products, setProducts] = useState<Product[]>(isSupabaseConfigured ? [] : import.meta.env.DEV ? demoProducts : []);
  const [catalogLoading, setCatalogLoading] = useState(isSupabaseConfigured);
  const [catalogError, setCatalogError] = useState(!isSupabaseConfigured && !import.meta.env.DEV ? 'The live product catalogue is not configured yet.' : '');
  const [category, setCategory] = useState('All products');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('featured');
  const sectionIds = ['home', 'discover', 'shop', 'contact'];
  const [activeSection, setActiveSection] = useState('home');
  const tabViewportRef = useRef<HTMLDivElement>(null);
  function navigateToSection(id: string) {
    const index = sectionIds.indexOf(id);
    const viewport = tabViewportRef.current;
    if (index < 0 || !viewport) return;
    viewport.scrollTo({ left: index * viewport.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setActiveSection(id);
    setMenuOpen(false);
  }

  const [cart, setCart] = useState<CartLine[]>(() => {
    try {
      const saved = localStorage.getItem('slb-cart-v1');
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((line): line is CartLine =>
        typeof line === 'object' && line !== null &&
        'product' in line && typeof line.product === 'object' && line.product !== null &&
        'id' in line.product && typeof line.product.id === 'string' &&
        'name' in line.product && typeof line.product.name === 'string' &&
        'category' in line.product && typeof line.product.category === 'string' &&
        'price' in line.product && typeof line.product.price === 'number' && Number.isFinite(line.product.price) &&
        'description' in line.product && typeof line.product.description === 'string' &&
        'image' in line.product && typeof line.product.image === 'string' &&
        'quantity' in line && typeof line.quantity === 'number' && Number.isInteger(line.quantity) &&
        line.quantity > 0 && line.quantity <= MAX_PRODUCT_QUANTITY
      ).slice(0, MAX_CART_LINES);
    } catch { return []; }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('slb-wishlist-v1');
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 500) : [];
    } catch { return []; }
  });
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<BeautyArticle | null>(null);
  const [homeCategory, setHomeCategory] = useState('All products');
  const homeFeatured = useMemo(() => [...products].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))), [products]);
  const homeOffers = useMemo(() => products.filter((product) => Boolean(product.discountPercent)).slice(0, 4), [products]);
  const [careProduct, setCareProduct] = useState<Product | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [ownerAuthenticated, setOwnerAuthenticated] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setOwnerAuthenticated(data.session?.user.app_metadata?.role === 'admin');
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setOwnerAuthenticated(session?.user.app_metadata?.role === 'admin');
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  useEffect(() => {
    try { localStorage.setItem('slb-cart-v1', JSON.stringify(cart)); } catch { /* Keep in-memory cart usable when storage is unavailable. */ }
  }, [cart]);
  useEffect(() => {
    try { localStorage.setItem('slb-wishlist-v1', JSON.stringify(wishlist)); } catch { /* Keep in-memory wishlist usable when storage is unavailable. */ }
  }, [wishlist]);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const refreshProducts = () => {
      fetchActiveProducts()
        .then((items) => {
          if (!active) return;
          setProducts(items);
          setCart((current) => current.map((line) => {
            const updated = items.find((product) => product.id === line.product.id);
            return updated ? { ...line, product: updated } : line;
          }));
        })
        .catch((error: unknown) => { if (active) setCatalogError(error instanceof Error ? error.message : 'Unable to load products.'); })
        .finally(() => { if (active) setCatalogLoading(false); });
    };
    refreshProducts();
    const refreshInterval = window.setInterval(refreshProducts, 60_000);
    return () => { active = false; window.clearInterval(refreshInterval); };
  }, []);

  const categories = useMemo(() => {
    const available = isSupabaseConfigured ? [...new Set(products.map((product) => product.category))] : demoCategories.slice(1);
    return ['All products', ...available];
  }, [products]);
  const filtered = useMemo(() => {
    const matches = products.filter((product) =>
      (category === 'All products' || product.category === category) &&
      `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(search.trim().toLowerCase()),
    );
    return [...matches].sort((left, right) => {
      if (sort === 'price-low') return left.price - right.price;
      if (sort === 'price-high') return right.price - left.price;
      if (sort === 'name') return left.name.localeCompare(right.name);
      return Number(Boolean(right.featured)) - Number(Boolean(left.featured));
    });
  }, [products, category, search, sort]);
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0);

  function add(product: Product) {
    if (getProductAvailability(product) === 'out-of-stock') {
      setNotice(`${product.name} is currently unavailable to order.`);
      window.setTimeout(() => setNotice(''), 2200);
      return;
    }
    if (!cart.some((line) => line.product.id === product.id) && cart.length >= MAX_CART_LINES) {
      setNotice(`Your bag can contain up to ${MAX_CART_LINES} different products.`);
      window.setTimeout(() => setNotice(''), 2200);
      return;
    }
    if ((cart.find((line) => line.product.id === product.id)?.quantity ?? 0) >= MAX_PRODUCT_QUANTITY) {
      setNotice(`Maximum ${MAX_PRODUCT_QUANTITY} per product.`);
      window.setTimeout(() => setNotice(''), 2200);
      return;
    }
    setCart((current) => {
      const line = current.find((item) => item.product.id === product.id);
      return line
        ? current.map((item) => item.product.id === product.id ? { ...item, quantity: clampProductQuantity(item.quantity, 1) } : item)
        : [...current, { product, quantity: 1 }];
    });
    setNotice(`${product.name} added to your bag`);
    window.setTimeout(() => setNotice(''), 2200);
  }

  function changeQuantity(id: string, change: number) {
    setCart((current) => current.map((line) => line.product.id === id ? { ...line, quantity: clampProductQuantity(line.quantity, change) } : line).filter((line) => line.quantity > 0));
  }

  return (
    <div className="app-shell">
      <div className="announcement">A little more love in every beauty routine <span>✦</span></div>
      <header className="site-header">
        <button className="icon-button mobile-menu" aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
        <a className="wordmark" href="#home" onClick={(event) => { event.preventDefault(); navigateToSection('home'); }} aria-label="Super Love Beauty Services home"><img src="/icons/super-love-logo.svg" alt="Super Love Beauty Services — Your number one beauty spot" /></a>
        <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Main navigation">
          <a href="#home" onClick={(event) => { event.preventDefault(); navigateToSection('home'); }}>Home</a><a href="#shop" onClick={(event) => { event.preventDefault(); navigateToSection('shop'); }}>Shop</a><a href="#contact" onClick={(event) => { event.preventDefault(); navigateToSection('contact'); }}>Contact</a>
        </nav>
        <div className="header-actions">
          <label className="header-search"><Search size={17}/><input aria-label="Search products" placeholder="Search beauty..." value={search} onChange={(event) => setSearch(event.target.value)}/></label>
          <button className="admin-entry" onClick={() => setAdminOpen(true)}>{ownerAuthenticated ? "Owner tools" : "Owner sign in"}</button><button className="icon-button bag-button" aria-label={`Shopping bag, ${count} items`} onClick={() => setCartOpen(true)}><ShoppingBag/><span>{count}</span></button>
        </div>
      </header>
      <nav className="section-tabs" aria-label="Store sections">
        <div className="section-tabs-track">
          {[['home', 'Home'], ['discover', 'Discover'], ['shop', 'Shop'], ['contact', 'Contact']].map(([id, title]) => (
            <button key={id} type="button" className={activeSection === id ? 'section-tab active' : 'section-tab'} aria-current={activeSection === id ? 'page' : undefined} onClick={() => navigateToSection(id)}>{title}</button>
          ))}
          <span className="section-tabs-indicator" style={{ left: 'calc(' + (['home', 'discover', 'shop', 'contact'].indexOf(activeSection) * 25) + '% + 4px)' }} aria-hidden="true" />
        </div>
      </nav>
      {ownerAuthenticated && <div className="owner-session-banner" role="status"><span><strong>Owner mode active</strong> · You are viewing the customer storefront with business-management access.</span><button type="button" onClick={() => setAdminOpen(true)}>Manage store</button></div>}
      <main>
        <div className="tab-viewport" ref={tabViewportRef} onScroll={(event) => {
          const index = Math.round(event.currentTarget.scrollLeft / Math.max(event.currentTarget.clientWidth, 1));
          const nextSection = sectionIds[index];
          if (nextSection) setActiveSection(nextSection);
        }}>
          <section className="tab-panel" id="home" aria-label="Home">
        <section className="hero home-hero">
          <div className="hero-copy">
            <p className="eyebrow"><Sparkles size={15}/> YOUR NUMBER ONE BEAUTY SPOT</p>
            <h1>Feel beautiful.<br/><em>Love every</em> moment.</h1>
            <p className="hero-description">A thoughtful beauty edit, helpful inspiration and little touches that make your everyday routine feel special.</p>
            <a className="primary-button" href="#home-featured" onClick={(event) => { event.preventDefault(); document.getElementById('home-featured')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>Explore our favourites <ArrowRight size={17}/></a>
            <p className="hero-footnote">✦ A little self-love goes a long way.</p>
          </div>
          <div className="hero-art" role="img" aria-label="Beauty products arranged in a soft rose and gold setting">
            <div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/>
            <div className="hero-image-card"><img src="https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=1100&q=90" alt="Curated beauty and makeup products"/></div>
            <div className="hero-sticker"><span>LOVE</span><small>YOURSELF</small><b>♡</b></div><div className="hero-caption">Beauty, with a little more love.</div>
          </div>
        </section>
        <section className="benefits" aria-label="Shopping benefits">
          <div><span>✧</span><p><strong>Beauty favourites</strong><small>Thoughtfully selected</small></p></div>
          <div><span>♡</span><p><strong>Easy ordering</strong><small>Simple checkout</small></p></div>
          <div><span>⌂</span><p><strong>Your choice</strong><small>Delivery or shop pickup</small></p></div>
        </section>
        <PromotionBanner />
        <section className="home-featured section-wrap" id="home-featured" aria-labelledby="home-featured-title">
          <div className="section-heading"><div><p className="eyebrow">THE STORE'S FEATURED EDIT</p><h2 id="home-featured-title">The beauty edit <em>right now.</em></h2></div><p>Browse selected products and add your favourites straight to your bag.</p></div>
          <div className="home-category-pills" aria-label="Filter Home products">{categories.map((item) => <button type="button" key={item} className={homeCategory === item ? 'active' : ''} onClick={() => setHomeCategory(item)}>{item}</button>)}</div>
          {catalogLoading && <p className="empty-state" role="status">Loading the latest beauty collection…</p>}
          {catalogError && <p className="empty-state" role="alert">{catalogError}</p>}
          {!catalogLoading && !catalogError && homeFeatured.filter((product) => homeCategory === 'All products' || product.category === homeCategory).slice(0, 4).length === 0 && <p className="empty-state">Products selected by the store will appear here. Please check back soon.</p>}
          <div className="product-grid home-product-grid">
            {homeFeatured.filter((product) => homeCategory === 'All products' || product.category === homeCategory).slice(0, 4).map((product) => <article className="product-card" key={product.id}>
              <div className="product-image"><img src={product.image} alt={product.name} loading="lazy"/><button className="wishlist-button" aria-label={wishlist.includes(product.id) ? 'Remove '+product.name+' from wishlist' : 'Save '+product.name} aria-pressed={wishlist.includes(product.id)} onClick={() => setWishlist((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])}><Heart size={18} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'}/></button>{product.discountPercent && <span className="product-sale-tag">{product.discountPercent}% OFF</span>}{product.featured && !product.discountPercent && <span className="product-tag">LOVED</span>}{getProductAvailability(product) === 'out-of-stock' && <span className="product-availability-tag">Currently unavailable</span>}</div>
              <div className="product-info"><p className="product-category">{product.category}</p><h3>{product.name}</h3><p className="product-description">{product.description}</p><div className="product-buy"><span className="product-price-stack"><strong>{formatUGX(product.price)}</strong>{product.compareAtPrice && <del>{formatUGX(product.compareAtPrice)}</del>}</span><button onClick={() => add(product)} disabled={getProductAvailability(product) === 'out-of-stock' || (cart.find((line) => line.product.id === product.id)?.quantity ?? 0) >= MAX_PRODUCT_QUANTITY}>{getProductAvailability(product) === 'out-of-stock' ? 'Unavailable' : <><Plus size={17}/> Add</>}</button></div><button className="product-details-link" type="button" onClick={() => setSelectedProduct(product)}>View product details <ArrowRight size={14}/></button></div>
            </article>)}
          </div>
        </section>
        <section className="home-offers section-wrap" aria-labelledby="home-offers-title">
          <div className="section-heading"><div><p className="eyebrow">A LITTLE SOMETHING EXTRA</p><h2 id="home-offers-title">Offers worth <em>loving.</em></h2></div><p>Current product savings from the live store catalogue.</p></div>
          {homeOffers.length === 0 ? <p className="home-offers-empty">There are no discounted products at the moment. Check back for the next special offer.</p> : <div className="home-offer-list">{homeOffers.map((product) => <button type="button" className="home-offer-item" key={product.id} onClick={() => setSelectedProduct(product)}><img src={product.image} alt=""/><span><strong>{product.name}</strong><small>{product.discountPercent}% saving · {formatUGX(product.price)}</small></span><ArrowRight size={17}/></button>)}</div>}
        </section>
        <section className="home-confidence section-wrap"><div><p className="eyebrow">A LOVELY EXPERIENCE, MADE SIMPLE</p><h2>Thoughtful details. <em>Easy shopping.</em></h2><p>Explore product information, ask the store a private question and choose delivery or shop pickup during checkout. Product details are shown as supplied by the store.</p></div><button className="primary-button" type="button" onClick={() => window.dispatchEvent(new Event('slb:open-customer-care'))}>Ask us a question <MessageCircle size={16}/></button></section>
        <BeautyJournal onRead={setSelectedArticle}/>
          </section>
          <section className="tab-panel" id="discover" aria-label="Discover Super Love Beauty">
        <PromotionBanner />
        <section className="showcase-intro section-wrap" aria-label="Discover Super Love Beauty">
          <p className="eyebrow">MORE THAN A SHOPPING BAG</p>
          <h2>Explore everything Super Love <em>has to offer.</em></h2>
          <p>Browse the collection, discover products and learn what is available. When you find something you love, you can add it to your bag and place an order.</p>
          <a href="#shop" className="showcase-text-link" onClick={(event) => { event.preventDefault(); navigateToSection('shop'); }}>Discover the collection <ArrowRight size={16}/></a>
        </section>
        <section className="guided-discovery section-wrap" aria-labelledby="guided-discovery-title">
          <div className="guided-discovery-heading">
            <p className="eyebrow">FIND YOUR STARTING POINT</p>
            <h2 id="guided-discovery-title">What would you like to <em>explore?</em></h2>
            <p>Choose an area of the collection to see products currently listed by Super Love Beauty. These are browsing categories, not medical recommendations or promises of results.</p>
          </div>
          <div className="guided-discovery-grid">
            {categories.filter((item) => item !== 'All products').map((item) => (
              <button className="guided-discovery-card" key={item} type="button" onClick={() => setCategory(item)}>
                <span className="guided-discovery-icon" aria-hidden="true">{item.slice(0, 1).toUpperCase()}</span>
                <span className="guided-discovery-card-copy"><strong>{item}</strong><small>Explore {products.filter((product) => product.category === item).length} listed {products.filter((product) => product.category === item).length === 1 ? 'product' : 'products'}</small></span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="guided-discovery-trust"><strong>Want to know more before buying?</strong> Ask the store about a product’s ingredients, manufacturer directions, suitability and the evidence behind any advertised benefits. Product results can vary, and no outcome is guaranteed.</p>
        </section>
        <section className="category-discovery section-wrap" aria-labelledby="category-title">
          <div className="discovery-heading"><div><p className="eyebrow">EXPLORE THE COLLECTION</p><h2 id="category-title">Shop by <em>category</em></h2></div><p>Find the little things that make you feel lovely.</p></div>
          <div className="category-discovery-grid">
            {categories.filter((item) => item !== 'All products').map((item) => (
              <button className={category === item ? 'category-tile active' : 'category-tile'} key={item} onClick={() => setCategory(item)}>
                <span>{item.slice(0, 1).toUpperCase()}</span><strong>{item}</strong><small>{products.filter((product) => product.category === item).length} {products.filter((product) => product.category === item).length === 1 ? 'product' : 'products'}</small><ArrowRight size={16}/>
              </button>
            ))}
          </div>
        </section>
        <section className="discover-catalogue section-wrap" aria-labelledby="discover-catalogue-title">
          <div className="section-heading"><div><p className="eyebrow">THE COMPLETE COLLECTION</p><h2 id="discover-catalogue-title">Explore all <em>products</em></h2></div><p>Browse every product currently listed by the store, including limited offers.</p></div>
          <div className="shop-toolbar">
            <div className="category-tabs" aria-label="Filter discovered products">{categories.map((item) => <button key={item} className={category === item ? "category-tab active" : "category-tab"} onClick={() => setCategory(item)}>{item}</button>)}</div>
            <label className="sort-control">Sort by <select aria-label="Sort discovered products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name</option></select></label>
          </div>
          <label className="mobile-catalog-search"><Search size={17}/><input aria-label="Search discovered products" placeholder="Search products and categories..." value={search} onChange={(event) => setSearch(event.target.value)}/>{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={16}/></button>}</label>
          <p className="catalog-result-count" aria-live="polite">Showing {filtered.length} of {products.length} products</p>
          {catalogError && <p className="empty-state" role="alert">{catalogError}</p>}
          {catalogLoading && <p className="empty-state" role="status">Loading the latest beauty collection…</p>}
          {!catalogLoading && !catalogError && isSupabaseConfigured && products.length === 0 && <p className="empty-state">Our collection is being prepared. Please check back soon.</p>}
          <div className="product-grid">
            {filtered.map((product) => <article className="product-card" key={product.id}>
              <div className="product-image"><img src={product.image} alt={product.name} loading="lazy"/><button className="wishlist-button" aria-label={wishlist.includes(product.id) ? "Remove " + product.name + " from wishlist" : "Save " + product.name} aria-pressed={wishlist.includes(product.id)} onClick={() => setWishlist((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])}><Heart size={18} fill={wishlist.includes(product.id) ? "currentColor" : "none"}/></button>{product.discountPercent && <span className="product-sale-tag">{product.discountPercent}% OFF</span>}{product.featured && !product.discountPercent && <span className="product-tag">LOVED</span>}{getProductAvailability(product) === "out-of-stock" && <span className="product-availability-tag">Currently unavailable</span>}</div>
              <div className="product-info"><p className="product-category">{product.category}</p><h3>{product.name}</h3><p className="product-description">{product.description}</p><div className="product-buy"><span className="product-price-stack"><strong>{formatUGX(product.price)}</strong>{product.compareAtPrice && <del>{formatUGX(product.compareAtPrice)}</del>}</span><button onClick={() => add(product)} disabled={getProductAvailability(product) === "out-of-stock" || (cart.find((line) => line.product.id === product.id)?.quantity ?? 0) >= MAX_PRODUCT_QUANTITY}>{getProductAvailability(product) === "out-of-stock" ? "Unavailable" : <><Plus size={17}/> Add</>}</button></div><button className="product-details-link" type="button" onClick={() => setSelectedProduct(product)}>View product details <ArrowRight size={14}/></button></div>
            </article>)}
            {!catalogLoading && products.length > 0 && filtered.length === 0 && <p className="empty-state">No products match your search. Try another name or category.</p>}
          </div>
        </section>
          </section>
          <section className="tab-panel" id="shop" aria-label="Shop">
        <section className="shop-section section-wrap">
          <div className="section-heading"><div><p className="eyebrow">THE BEAUTY EDIT</p><h2>Find your <em>favourite</em></h2></div><p>Little luxuries for your everyday glow.</p></div>
          <div className="shop-toolbar">
            <div className="category-tabs" aria-label="Product categories">{categories.map((item) => <button key={item} className={category === item ? 'category-tab active' : 'category-tab'} onClick={() => setCategory(item)}>{item}</button>)}</div>
            <label className="sort-control">Sort by <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name</option></select></label>
          </div>
          <label className="mobile-catalog-search"><Search size={17}/><input aria-label="Search the collection" placeholder="Search products and categories..." value={search} onChange={(event) => setSearch(event.target.value)}/>{search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={16}/></button>}</label>
          <p className="catalog-result-count" aria-live="polite">Showing {filtered.length} of {products.length} products</p>
          {catalogError && <p className="empty-state" role="alert">{catalogError}</p>}
          {catalogLoading && <p className="empty-state" role="status">Loading the latest beauty collection…</p>}
          {!catalogLoading && !catalogError && isSupabaseConfigured && products.length === 0 && <p className="empty-state">Our collection is being prepared. Please check back soon.</p>}
          <div className="product-grid">
            {filtered.map((product) => <article className="product-card" key={product.id}>
              <div className="product-image"><img src={product.image} alt={product.name} loading="lazy"/><button className="wishlist-button" aria-label={wishlist.includes(product.id) ? `Remove ${product.name} from wishlist` : `Save ${product.name}`} aria-pressed={wishlist.includes(product.id)} onClick={() => setWishlist((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])}><Heart size={18} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'}/></button>{product.discountPercent && <span className="product-sale-tag">{product.discountPercent}% OFF</span>}{product.featured && !product.discountPercent && <span className="product-tag">LOVED</span>}{getProductAvailability(product) === 'out-of-stock' && <span className="product-availability-tag">Currently unavailable</span>}</div>
              <div className="product-info"><p className="product-category">{product.category}</p><h3>{product.name}</h3><p className="product-description">{product.description}</p><div className="product-buy"><span className="product-price-stack"><strong>{formatUGX(product.price)}</strong>{product.compareAtPrice && <del>{formatUGX(product.compareAtPrice)}</del>}</span><button onClick={() => add(product)} disabled={getProductAvailability(product) === 'out-of-stock' || (cart.find((line) => line.product.id === product.id)?.quantity ?? 0) >= MAX_PRODUCT_QUANTITY}>{getProductAvailability(product) === 'out-of-stock' ? 'Unavailable' : <><Plus size={17}/> Add</>}</button></div><button className="product-details-link" type="button" onClick={() => setSelectedProduct(product)}>View product details <ArrowRight size={14}/></button></div>
            </article>)}
            {!catalogLoading && products.length > 0 && filtered.length === 0 && <p className="empty-state">No products match your search. Try another name or category.</p>}
          </div>
        </section>
          </section>
          <section className="tab-panel" id="contact" aria-label="Contact">
        <section className="contact-page section-wrap" aria-labelledby="contact-title">
          <div className="contact-page-heading"><p className="eyebrow">WE ARE HERE TO HELP</p><h2 id="contact-title">Let's make it<br/><em>easy to reach us.</em></h2><p>Questions about a product, an order or visiting the store? Choose the contact method that works best for you.</p></div>
          <div className="contact-card-grid">
            <article className="contact-card contact-card-primary"><span className="contact-card-icon"><MessageCircle size={22}/></span><p className="eyebrow">QUICK RESPONSE</p><h3>Chat with us on WhatsApp</h3><p>Send the store a message about products, availability or your order.</p><a className="contact-action contact-action-light" href="https://wa.me/256703294413?text=Hello%20Super%20Love%20Beauty%2C%20I%20have%20an%20enquiry." target="_blank" rel="noreferrer">Message on WhatsApp <ArrowRight size={16}/></a></article>
            <article className="contact-card"><span className="contact-card-icon"><Phone size={22}/></span><p className="eyebrow">CALL THE STORE</p><h3>Speak to our team</h3><p>Call us directly if you would prefer to talk.</p><a className="contact-action" href="tel:+256741400500">0741 400 500 <ArrowRight size={16}/></a></article>
            <article className="contact-card"><span className="contact-card-icon"><MapPin size={22}/></span><p className="eyebrow">FIND THE STORE</p><h3>Visit Super Love Beauty</h3><p>Kisenyi Tax Park, opposite Gwanda Mall.</p><a className="contact-action" href="https://www.google.com/maps/search/?api=1&query=Kisenyi%20Tax%20Park%2C%20opposite%20Gwanda%20Mall%2C%20Kampala%2C%20Uganda" target="_blank" rel="noreferrer">Get directions <Navigation size={16}/></a></article>
            <article className="contact-card"><span className="contact-card-icon"><Clock3 size={22}/></span><p className="eyebrow">WHEN TO VISIT</p><h3>Opening hours</h3><p>Hours have not yet been confirmed. Please call or WhatsApp before making a trip.</p><span className="contact-detail-note">Contact us to check today's hours</span></article>
          </div>
          <div className="contact-enquiry"><div><p className="eyebrow">A PRIVATE ENQUIRY</p><h3>Rather send us a message here?</h3><p>Use our private enquiry form. Your message is saved for the authorised store team to review.</p></div><button className="primary-button" type="button" onClick={() => window.dispatchEvent(new Event('slb:open-customer-care'))}>Send a private enquiry <ArrowRight size={16}/></button></div>
          <p className="contact-email-note">Business email: not currently published. We will add it once the store confirms the correct address.</p>
        </section>
          </section>
        </div>
      </main>
      <footer className="site-footer"><a className="footer-brand" href="#home">Super Love Beauty</a><button className="footer-track-link" onClick={() => setLookupOpen(true)}>Track order</button><span>Your number one beauty spot</span><small>© {new Date().getFullYear()} Super Love Beauty Services</small></footer>
      {notice && <div className="toast" role="status"><Check size={17}/>{notice}</div>}
      {cartOpen && <div className="drawer-backdrop" onClick={() => setCartOpen(false)}><aside className="cart-drawer" aria-label="Shopping bag" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-heading"><div><p className="eyebrow">YOUR SELECTION</p><h2>Shopping bag <span>({count})</span></h2></div><button className="icon-button" aria-label="Close shopping bag" onClick={() => setCartOpen(false)}><X/></button></div>
        {cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={34}/><h3>Your bag is waiting</h3><p>Add a few beauty favourites to get started.</p><button className="primary-button" onClick={() => setCartOpen(false)}>Explore products</button></div> : <><div className="cart-lines">{cart.map((line) => <div className="cart-line" key={line.product.id}><img src={line.product.image} alt=""/><div className="cart-line-info"><strong>{line.product.name}</strong><span>{formatUGX(line.product.price)}</span><div className="quantity-control"><button aria-label={`Decrease ${line.product.name} quantity`} onClick={() => changeQuantity(line.product.id, -1)}><Minus size={14}/></button><span>{line.quantity}</span><button aria-label={`Increase ${line.product.name} quantity`} onClick={() => changeQuantity(line.product.id, 1)} disabled={line.quantity >= MAX_PRODUCT_QUANTITY}><Plus size={14}/></button></div></div></div>)}</div><div className="cart-summary"><div><span>Subtotal</span><strong>{formatUGX(subtotal)}</strong></div><small>Delivery or pickup details are selected at checkout.</small><button className="primary-button checkout-button" onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>Continue to checkout <ArrowRight size={17}/></button></div></>}
      </aside></div>}
      <button className="mobile-shop-cta" onClick={() => setCartOpen(true)}><ShoppingBag size={17}/> Bag · {count} · {formatUGX(subtotal)}</button>
      {selectedArticle && <div className="product-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedArticle(null); }}>
        <section className="journal-article-panel" role="dialog" aria-modal="true" aria-labelledby="journal-article-title">
          <button className="icon-button product-detail-close" type="button" aria-label="Close article" onClick={() => setSelectedArticle(null)}><X/></button>
          {selectedArticle.cover_image_url && <img className="journal-article-cover" src={selectedArticle.cover_image_url} alt=""/>}
          <p className="eyebrow">{selectedArticle.category}</p><h2 id="journal-article-title">{selectedArticle.title}</h2><p className="journal-article-excerpt">{selectedArticle.excerpt}</p><div className="journal-article-content">{selectedArticle.content}</div>
          <p className="product-information-disclaimer">This article is general beauty information, not medical advice. Follow product packaging and manufacturer instructions, and seek qualified advice for personal health concerns.</p>
        </section>
      </div>}
      {selectedProduct && <div className="product-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedProduct(null); }}>
        <section className="product-detail-panel" role="dialog" aria-modal="true" aria-labelledby="product-detail-title">
          <button className="icon-button product-detail-close" type="button" aria-label="Close product details" onClick={() => setSelectedProduct(null)}><X/></button>
          <div className="product-detail-layout">
            <div className="product-detail-image"><img src={selectedProduct.image} alt={selectedProduct.name}/></div>
            <div className="product-detail-copy">
              <p className="eyebrow">{selectedProduct.category}</p>
              <h2 id="product-detail-title">{selectedProduct.name}</h2>
              <div className="product-detail-price-wrap"><strong className="product-detail-price">{formatUGX(selectedProduct.price)}</strong>{selectedProduct.compareAtPrice && <><del>{formatUGX(selectedProduct.compareAtPrice)}</del>{selectedProduct.discountPercent && <span className="product-sale-tag">{selectedProduct.discountPercent}% OFF</span>}</>}</div>
              <p>{selectedProduct.description}</p>
              {(selectedProduct.manufacturer || selectedProduct.ingredients || selectedProduct.usageInstructions || selectedProduct.suitabilityNotes || selectedProduct.informationSource || (selectedProduct.expectedTimeframe && selectedProduct.timeframeSource)) && (
                <section className="product-information" aria-label="Product information">
                  <h3>Product information</h3>
                  {selectedProduct.manufacturer && <div><strong>Manufacturer / brand</strong><p>{selectedProduct.manufacturer}</p></div>}
                  {selectedProduct.ingredients && <div><strong>Ingredients</strong><p>{selectedProduct.ingredients}</p></div>}
                  {selectedProduct.usageInstructions && <div><strong>Manufacturer usage directions</strong><p>{selectedProduct.usageInstructions}</p></div>}
                  {selectedProduct.suitabilityNotes && <div><strong>Suitability and precautions</strong><p>{selectedProduct.suitabilityNotes}</p></div>}
                  {selectedProduct.informationSource && <p className="product-information-source">Information source: {selectedProduct.informationSource}</p>}
                  {selectedProduct.expectedTimeframe && selectedProduct.timeframeSource && <div><strong>Documented expected timeframe</strong><p>{selectedProduct.expectedTimeframe}</p><p className="product-information-source">Timeframe source: {selectedProduct.timeframeSource}</p></div>}
                  <p className="product-information-disclaimer">Check the original packaging and manufacturer guidance before use. Information shown here is provided by the store and is not medical advice or a guarantee of results.</p>
                </section>
              )}
              <button className="product-detail-wishlist" type="button" onClick={() => setCareProduct(selectedProduct)}>Ask a private question about this product</button>
              <p className={getProductAvailability(selectedProduct) === 'out-of-stock' ? 'product-detail-availability unavailable' : 'product-detail-availability'}>{getProductAvailability(selectedProduct) === 'out-of-stock' ? 'Currently unavailable to order' : 'Available to order'}</p>
              <p className="product-detail-note">Product information is provided as listed by Super Love Beauty. Contact the store if you need additional details before ordering.</p>
              <button className="primary-button product-detail-add" type="button" onClick={() => { add(selectedProduct); setSelectedProduct(null); }} disabled={getProductAvailability(selectedProduct) === 'out-of-stock' || (cart.find((line) => line.product.id === selectedProduct.id)?.quantity ?? 0) >= MAX_PRODUCT_QUANTITY}><ShoppingBag size={17}/> {getProductAvailability(selectedProduct) === 'out-of-stock' ? 'Unavailable' : 'Add to bag'}</button>
              <button className="product-detail-wishlist" type="button" aria-pressed={wishlist.includes(selectedProduct.id)} onClick={() => setWishlist((current) => current.includes(selectedProduct.id) ? current.filter((id) => id !== selectedProduct.id) : [...current, selectedProduct.id])}><Heart size={16} fill={wishlist.includes(selectedProduct.id) ? 'currentColor' : 'none'}/>{wishlist.includes(selectedProduct.id) ? 'Saved to wishlist' : 'Save to wishlist'}</button>
            </div>
          </div>
        </section>
      </div>}
      {adminOpen && <AdminPanel onClose={() => setAdminOpen(false)} onAuthChange={setOwnerAuthenticated} />}
      {checkoutOpen && <Checkout lines={cart} subtotal={subtotal} onClose={() => setCheckoutOpen(false)} onPlaced={() => setCart([])} />}
      {lookupOpen && <OrderLookup onClose={() => setLookupOpen(false)} />}
      <Feedback />
      <CustomerCare products={products} selectedProduct={careProduct} onClose={() => setCareProduct(null)} />
    </div>
  );
}