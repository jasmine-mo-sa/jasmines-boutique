# Jasmine’s Boutique

A modest fashion storefront for Canada with Stripe-hosted Checkout.

## Run locally

1. Use Node.js 20 or newer.
2. Copy `.env.example` to `.env` and add a Stripe test restricted key with Checkout Session create and read permissions.
3. Install dependencies with `npm install`.
4. Start the site with `npm start` and open <http://localhost:4242>.
5. In another terminal, forward Stripe test events with `stripe listen --forward-to localhost:4242/api/stripe-webhook`, then put the printed `whsec_...` value in `.env` as `STRIPE_WEBHOOK_SECRET` and restart the server.

The server validates item IDs and quantities against its own catalog, so it ignores prices sent by the browser. Checkout is in CAD, accepts Canadian billing and shipping addresses, and charges $12 shipping below $125 or no shipping fee at $125 and above. Tax collection is not configured.

## Deploy to Vercel

Import this repository in Vercel with the repository root as the project root. The static storefront and `/api` serverless functions are detected automatically. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in the Vercel project’s Environment Variables settings when you are ready to enable payments. Set `BASE_URL` to the production URL if you need to override Vercel’s automatic domain detection. Add a Stripe webhook endpoint at `https://your-domain/api/stripe-webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.async_payment_failed`.

The Vercel webhook verifies Stripe signatures and records a minimal payment event in function logs. The local Node server saves order details to `orders.jsonl`; that local file is not used by Vercel. Use Stripe Dashboard as the order source of truth and fulfill orders there. For automated fulfillment, connect a persistent order database before launch. Configure applicable Canadian tax registrations and tax behavior before enabling tax collection.
