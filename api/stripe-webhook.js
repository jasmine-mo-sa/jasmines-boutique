import { appendFile } from 'node:fs/promises';
import { getStripe } from '../lib/stripe.js';

export const config = { api: { bodyParser: false } };

async function rawBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error('Webhook payload too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const stripe = getStripe();
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(503).json({ error: 'Webhook is not configured.' });
  let event;
  try {
    event = stripe.webhooks.constructEvent(await rawBody(req), req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error('Stripe webhook signature check failed:', error.message);
    return res.status(400).json({ error: 'Invalid webhook signature.' });
  }
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;
      if (session.payment_status !== 'unpaid') {
        await appendFile('/tmp/jasmines-boutique-orders.jsonl', `${JSON.stringify({ eventId: event.id, sessionId: session.id, amountTotal: session.amount_total, currency: session.currency, recordedAt: new Date().toISOString() })}\n`, { mode: 0o600 });
        console.info(`Recorded paid order ${session.id}`);
      }
    }
    if (event.type === 'checkout.session.async_payment_failed') console.warn(`Asynchronous payment failed for ${event.data.object.id}`);
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('Stripe webhook processing failed:', error.message);
    return res.status(500).json({ error: 'Webhook processing failed.' });
  }
}
