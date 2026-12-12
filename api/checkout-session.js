import { getStripe } from '../lib/stripe.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  const stripe = getStripe();
  if (!stripe) return res.status(503).json({ error: 'Checkout is not configured.' });
  const sessionId = req.query.session_id;
  if (!sessionId || !/^cs_(test|live)_/.test(sessionId)) return res.status(400).json({ error: 'Invalid checkout session.' });
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    return res.status(200).json({ paymentStatus: session.payment_status, customerEmail: session.customer_details?.email || null });
  } catch {
    return res.status(404).json({ error: 'Checkout session not found.' });
  }
}
