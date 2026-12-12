import { getCheckoutItems } from '../lib/catalog.js';
import { getStripe } from '../lib/stripe.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const stripe = getStripe();
  if (!stripe) return res.status(503).json({ error: 'Checkout is not configured yet. Add your Stripe key to the Vercel environment.' });
  try {
    const items = getCheckoutItems(req.body?.items);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const line_items = items.map(item => ({
      quantity: item.quantity,
      price_data: { currency: 'cad', unit_amount: item.price * 100, product_data: { name: item.name, description: item.detail, images: [item.image] } }
    }));
    const integrationIdentifier = `jasmine_boutique_${Array.from({ length: 8 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('')}`;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const origin = (process.env.BASE_URL || `${req.headers['x-forwarded-proto'] || 'https'}://${host}`).replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment', line_items, billing_address_collection: 'required',
      shipping_address_collection: { allowed_countries: ['CA'] },
      shipping_options: [{ shipping_rate_data: {
        type: 'fixed_amount', fixed_amount: { amount: subtotal >= 125 ? 0 : 1200, currency: 'cad' },
        display_name: subtotal >= 125 ? 'Complimentary Canada shipping' : 'Canada shipping',
        delivery_estimate: { minimum: { unit: 'business_day', value: 3 }, maximum: { unit: 'business_day', value: 10 } }
      } }],
      success_url: `${origin}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancelled`,
      metadata: { store: 'Jasmine’s Boutique', country: 'CA' },
      integration_identifier: integrationIdentifier
    });
    return res.status(200).json({ url: session.url });
  } catch (error) {
    if (error.message.startsWith('Your bag') || error.message.startsWith('One of') || error.message.startsWith('You can add')) return res.status(400).json({ error: error.message });
    console.error('Could not create Stripe Checkout Session:', error.message);
    return res.status(500).json({ error: 'We could not open secure checkout. Please try again.' });
  }
}
