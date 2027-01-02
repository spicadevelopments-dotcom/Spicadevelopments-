import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const secretKeysRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
const publishableKeysRaw = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
const secretKeys = secretKeysRaw ? JSON.parse(secretKeysRaw) as Record<string, string> : {};
const publishableKeys = publishableKeysRaw ? JSON.parse(publishableKeysRaw) as Record<string, string> : {};
const serviceRoleKey = secretKeys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const allowedApiKeys = new Set([
  ...Object.values(publishableKeys),
  Deno.env.get('SUPABASE_ANON_KEY') || '',
].filter(Boolean));
if (!supabaseUrl || !serviceRoleKey || allowedApiKeys.size === 0) {
  throw new Error('Missing server Supabase configuration.');
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function rateLimitKey(phone: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(serviceRoleKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(phone.replace(/[^0-9]/g, '')));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return response(405, { error: 'Method not allowed.' });
  const apiKey = request.headers.get('apikey');
  if (!apiKey || !allowedApiKeys.has(apiKey)) return response(401, { error: 'A valid public application key is required.' });

  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (declaredLength > 32_768) return response(413, { error: 'Request is too large.' });
  const reader = request.body?.getReader();
  if (!reader) return response(400, { error: 'Request body is required.' });
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 32_768) {
        await reader.cancel();
        return response(413, { error: 'Request is too large.' });
      }
      chunks.push(value);
    }
  } catch {
    return response(400, { error: 'Request body could not be read.' });
  }
  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const rawBody = new TextDecoder().decode(bodyBytes);

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return response(400, { error: 'Request body must be valid JSON.' });
  }
  if (!isRecord(payload) || !['create', 'lookup'].includes(String(payload.action))) {
    return response(400, { error: 'Invalid checkout request.' });
  }

  if (payload.action === 'lookup') {
    if (typeof payload.order_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(payload.order_id)
      || typeof payload.access_token !== 'string' || payload.access_token.length < 40 || payload.access_token.length > 100) {
      return response(400, { error: 'Enter a valid order reference and access code.' });
    }
    const tokenHash = await hashToken(payload.access_token);
    const { data, error } = await admin.schema('public').rpc('get_guest_order', {
      p_order_id: payload.order_id,
      p_token_hash: tokenHash,
    });
    if (error) return response(404, { error: 'Order reference or access code is invalid.' });
    return response(200, { order: data });
  }

  const customer = payload.customer;
  const items = payload.items;
  if (!isRecord(customer) || !Array.isArray(items) || items.length < 1 || items.length > 30) {
    return response(400, { error: 'Please provide customer details and at least one product.' });
  }
  const name = typeof customer.name === 'string' ? customer.name.trim() : '';
  const phone = typeof customer.phone === 'string' ? customer.phone.trim() : '';
  const email = typeof customer.email === 'string' ? customer.email.trim() : '';
  const fulfillment = customer.fulfillment_method;
  const payment = customer.payment_method;
  const address = typeof customer.delivery_address === 'string' ? customer.delivery_address.trim() : '';
  const notes = typeof customer.notes === 'string' ? customer.notes.trim() : '';
  const phoneDigits = phone.replace(/[^0-9]/g, '').length;
  if (!name || name.length > 120 || !/^\+?[0-9 ()-]{7,30}$/.test(phone) || phoneDigits < 7
    || (customer.email !== undefined && customer.email !== null && typeof customer.email !== 'string')
    || email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    || (customer.notes !== undefined && customer.notes !== null && typeof customer.notes !== 'string') || notes.length > 1000 || !['delivery', 'pickup'].includes(String(fulfillment))
    || !['cash_on_delivery', 'mtn_momo', 'airtel_money', 'pay_on_pickup'].includes(String(payment))
    || (fulfillment === 'delivery' && (!address || address.length > 500))) {
    return response(400, { error: 'Please check your name, phone, email, delivery and payment details.' });
  }

  const normalizedItems: { product_id: string; quantity: number }[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!isRecord(item) || typeof item.product_id !== 'string'
      || !/^[0-9a-f-]{36}$/i.test(item.product_id)
      || !Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 20
      || seen.has(item.product_id)) {
      return response(400, { error: 'One or more product selections are invalid.' });
    }
    seen.add(item.product_id);
    normalizedItems.push({ product_id: item.product_id, quantity: Number(item.quantity) });
  }

  if (payload.discount_code !== undefined && payload.discount_code !== null && typeof payload.discount_code !== 'string') {
    return response(400, { error: 'Discount code must be text.' });
  }
  const discountCode = typeof payload.discount_code === 'string' ? payload.discount_code.trim() : null;
  if (discountCode && discountCode.length > 64) return response(400, { error: 'Discount code is too long.' });
  const expectedAmount = payload.expected_amount_ugx;
  if (expectedAmount !== undefined && (!Number.isSafeInteger(expectedAmount) || Number(expectedAmount) < 0 || Number(expectedAmount) > 2_000_000_000)) {
    return response(400, { error: 'Your cart total is invalid. Refresh your cart and try again.' });
  }
  let userId: string | null = null;
  const authorization = request.headers.get('authorization');
  if (authorization) {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return response(401, { error: 'Your sign-in session is invalid. Please sign in again.' });
    const bearer = match[1];
    if (!bearer.startsWith('sb_publishable_')) {
      try {
        const encodedClaims = bearer.split('.')[1];
        const normalizedClaims = encodedClaims?.replace(/-/g, '+').replace(/_/g, '/');
        const paddedClaims = normalizedClaims ? normalizedClaims.padEnd(Math.ceil(normalizedClaims.length / 4) * 4, '=') : '';
        const claims = paddedClaims ? JSON.parse(atob(paddedClaims)) as { sub?: string; role?: string } : null;
        if (claims?.sub) {
          const { data, error } = await admin.auth.getUser(bearer);
          if (error || !data.user) return response(401, { error: 'Your sign-in session is invalid. Please sign in again.' });
          userId = data.user.id;
        } else if (claims?.role !== 'anon') {
          return response(401, { error: 'Your sign-in session is invalid. Please sign in again.' });
        }
      } catch {
        return response(401, { error: 'Your sign-in session is invalid. Please sign in again.' });
      }
    }
  }

  const rateKey = await rateLimitKey(phone);
  const { data: withinLimit, error: limitError } = await admin.schema('public').rpc('consume_checkout_rate_limit', {
    p_key_hash: rateKey,
  });
  if (limitError) return response(503, { error: 'Checkout is temporarily unavailable. Please try again shortly.' });
  if (!withinLimit) return response(429, { error: 'Too many order attempts for this phone number. Please wait 15 minutes and try again.' });

  const guestToken = userId ? null : randomToken();
  const tokenHash = guestToken ? await hashToken(guestToken) : null;
  const checkoutArgs = {
    p_customer: {
      name, phone, email: email || null,
      fulfillment_method: fulfillment,
      payment_method: payment,
      delivery_address: fulfillment === 'delivery' ? address : null,
      notes,
    },
    p_items: normalizedItems,
    p_discount_code: discountCode || null,
    p_user_id: userId,
    p_guest_token_hash: tokenHash,
    ...(expectedAmount !== undefined ? { p_expected_amount: Number(expectedAmount) } : {}),
  };
  const { data, error } = await admin.schema('public').rpc('create_store_order', checkoutArgs);

  if (error) {
    const safeMessages = [
      'A selected product is no longer available.',
      'This discount code is invalid or no longer available.',
      'There is not enough stock',
      'Please check your contact details.',
      'A delivery address is required.',
      'A valid delivery address is required.',
      'Pay on pickup is available only for shop pickup.',
      'Cash on delivery is available only for delivery orders.',
      'Choose a valid fulfilment and payment method.',
      'An order must contain',
      'Product quantities must be',
      'Duplicate product lines',
      'Prices changed while you were shopping. Refresh your cart and review the updated total.',
    ];
    const message = safeMessages.find((candidate) => error.message.includes(candidate));
    return response(400, { error: message ? error.message : 'We could not place this order. Please review your cart and try again.' });
  }

  return response(201, {
    order: data,
    ...(guestToken ? { access_token: guestToken } : {}),
    message: 'Order placed. Payment remains unverified until the store confirms receipt.',
  });
});
