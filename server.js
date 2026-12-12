import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { appendFile, readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import Stripe from 'stripe';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4242);
const baseUrl = (process.env.BASE_URL || `http://localhost:${port}`).replace(/\/$/, '');
const catalog = {
  1: { name: 'The Noor Abaya', detail: 'Soft drape · Olive', price: 118, image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=900&q=82' },
  2: { name: 'Everyday Jersey Hijab', detail: 'Modal blend · Sand', price: 28, image: 'https://images.unsplash.com/photo-1584187838781-5d19a10c6e6f?auto=format&fit=crop&w=900&q=82' },
  3: { name: 'The Layla Dress', detail: 'Cotton voile · Rose', price: 96, image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=82' },
  4: { name: 'Linen Blend Thobe', detail: 'Lightweight linen · Stone', price: 112, image: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=900&q=82' },
  5: { name: 'Friday Knit Set', detail: 'Two-piece · Oat', price: 89, image: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=82' },
  6: { name: 'Little Star Kaftan', detail: 'Playful cotton · Sage', price: 54, image: 'https://images.unsplash.com/photo-1503919005314-30d93d07d823?auto=format&fit=crop&w=900&q=82' },
  7: { name: 'Sunday Best Set', detail: 'Soft cotton · Blush', price: 62, image: 'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&w=900&q=82' },
  8: { name: 'The Woven Prayer Set', detail: 'Three-piece set · Cream', price: 76, image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=82' }
};

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req, maxBytes = 16_384) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Request is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function createCheckout(req, res, stripe) {
  if (!stripe) return json(res, 503, { error: 'Checkout is not configured yet. Add your Stripe key to the server environment.' });
  try {
    const body = JSON.parse((await readBody(req)).toString('utf8'));
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
      return json(res, 400, { error: 'Your bag is empty or contains too many items.' });
    }
    const quantities = new Map();
    for (const item of body.items) {
      const id = Number(item.id);
      const quantity = Number(item.quantity);
      if (!catalog[id] || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return json(res, 400, { error: 'One of the items in your bag is invalid.' });
      }
      quantities.set(id, (quantities.get(id) || 0) + quantity);
      if (quantities.get(id) > 10) return json(res, 400, { error: 'You can add up to 10 of each item per order.' });
    }
    const items = [...quantities].map(([id, quantity]) => ({ ...catalog[id], id, quantity }));
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const line_items = items.map(item => ({
      quantity: item.quantity,
      price_data: {
        currency: 'cad',
        unit_amount: Math.round(item.price * 100),
        product_data: { name: item.name, description: item.detail, images: [item.image] }
      }
    }));
    const integrationIdentifier = `jasmine_boutique_${Array.from({ length: 8 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('')}`;
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items,
      billing_address_collection: 'required',
      shipping_address_collection: { allowed_countries: ['CA'] },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: { amount: subtotal >= 125 ? 0 : 1200, currency: 'cad' },
          display_name: subtotal >= 125 ? 'Complimentary Canada shipping' : 'Canada shipping',
          delivery_estimate: { minimum: { unit: 'business_day', value: 3 }, maximum: { unit: 'business_day', value: 10 } }
        }
      }],
      success_url: `${baseUrl}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?checkout=cancelled`,
      metadata: { store: 'Jasmine’s Boutique', country: 'CA' },
      integration_identifier: integrationIdentifier
    });
    return json(res, 200, { url: session.url });
  } catch (error) {
    if (error instanceof SyntaxError) return json(res, 400, { error: 'Checkout request must be valid JSON.' });
    console.error('Could not create Stripe Checkout Session:', error.message);
    return json(res, 500, { error: 'We could not open secure checkout. Please try again.' });
  }
}

async function recordPayment(event) {
  const session = event.data.object;
  if (session.payment_status === 'unpaid') return;
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100 });
  let seen = false;
  try {
    const existing = await readFile(join(root, 'orders.jsonl'), 'utf8');
    seen = existing.split('\n').some(line => {
      if (!line) return false;
      try { return JSON.parse(line).eventId === event.id; } catch { return false; }
    });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (seen) return;
  const order = {
    eventId: event.id,
    sessionId: session.id,
    paymentIntent: session.payment_intent,
    paidAt: new Date().toISOString(),
    customerEmail: session.customer_details?.email || null,
    customerName: session.customer_details?.name || null,
    shippingAddress: session.shipping_details?.address || null,
    amountTotal: session.amount_total,
    currency: session.currency,
    lineItems: lineItems.data.map(item => ({ description: item.description, quantity: item.quantity, amountTotal: item.amount_total }))
  };
  await appendFile(join(root, 'orders.jsonl'), `${JSON.stringify(order)}\n`, { mode: 0o600 });
  console.info(`Recorded paid order ${session.id}`);
}

let stripe = null;
if (process.env.STRIPE_SECRET_KEY) stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', baseUrl);
  if (req.method === 'POST' && url.pathname === '/api/create-checkout-session') {
    return createCheckout(req, res, stripe);
  }
  if (req.method === 'GET' && url.pathname === '/api/checkout-session') {
    if (!stripe) return json(res, 503, { error: 'Checkout is not configured.' });
    const sessionId = url.searchParams.get('session_id');
    if (!sessionId || !/^cs_(test|live)_/.test(sessionId)) return json(res, 400, { error: 'Invalid checkout session.' });
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      return json(res, 200, { paymentStatus: session.payment_status, customerEmail: session.customer_details?.email || null });
    } catch {
      return json(res, 404, { error: 'Checkout session not found.' });
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/stripe-webhook') {
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return json(res, 503, { error: 'Webhook is not configured.' });
    let event;
    try {
      const rawBody = await readBody(req, 1_000_000);
      event = stripe.webhooks.constructEvent(rawBody, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
    } catch (error) {
      console.error('Stripe webhook signature check failed:', error.message);
      return json(res, 400, { error: 'Invalid webhook signature.' });
    }
    try {
      if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') await recordPayment(event);
      if (event.type === 'checkout.session.async_payment_failed') console.warn(`Asynchronous payment failed for ${event.data.object.id}`);
      return json(res, 200, { received: true });
    } catch (error) {
      console.error('Stripe webhook processing failed:', error.message);
      return json(res, 500, { error: 'Webhook processing failed.' });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
  const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const filePath = normalize(join(root, pathname));
  if (!filePath.startsWith(root) || !existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
  res.writeHead(200, { 'Content-Type': types[extname(filePath)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).pipe(res);
});

server.listen(port, () => console.info(`Jasmine’s Boutique is running at ${baseUrl}`));
