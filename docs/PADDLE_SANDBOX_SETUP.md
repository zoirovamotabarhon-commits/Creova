# CREOVA Paddle Sandbox setup

This integration is intentionally **Sandbox-only**. It does not enable live payments or alter the Chat module.

## What is included

- `paddle-checkout`: authenticated Edge Function that creates a Paddle Sandbox transaction for a server-configured coin package.
- `paddle-webhook`: verifies the raw-body `Paddle-Signature`, accepts only `transaction.completed`, checks the configured price/package and credits coins through an atomic, idempotent database function.
- `paddle_payment_events`: server-only event/transaction deduplication ledger.
- Live payments are rejected by `paddle-checkout` while `PADDLE_ENVIRONMENT` is not `sandbox`.

## Supabase Edge Function secrets

Set these in Supabase Dashboard → Edge Functions → Secrets. Never commit values to Git or send secrets in chat.

- `PADDLE_ENVIRONMENT=sandbox`
- `PADDLE_API_KEY`: Paddle **Sandbox** API key with transaction write permission.
- `PADDLE_WEBHOOK_SECRET`: endpoint secret for the Sandbox notification destination.
- `PADDLE_CHECKOUT_URL` (optional): an approved Sandbox checkout domain URL. If omitted, Paddle uses the account's default payment URL.
- `PADDLE_COIN_PACKAGES`: JSON object mapping CREOVA package keys to Sandbox price IDs and coin quantities, for example:
  `{"coins_100":{"price_id":"pri_REPLACE_WITH_SANDBOX_PRICE_ID","coins":100}}`

The functions use Supabase's server-side secret key (or legacy service-role key) from the Edge Function environment. Never expose it to the mobile app.

## Paddle Sandbox dashboard

1. Create a one-time product and price for each CREOVA coin package in Paddle Sandbox.
2. Copy each Sandbox price ID into `PADDLE_COIN_PACKAGES`. Do not use live price IDs.
3. Create a webhook/notification destination pointing to:
   `https://krlvzkfevvgorhwaplcb.supabase.co/functions/v1/paddle-webhook`
4. Subscribe to `transaction.completed` and copy that destination's endpoint secret into `PADDLE_WEBHOOK_SECRET`.
5. Use Paddle's webhook simulator to send a test event. A simulated event should not be used to credit a real wallet unless its signed payload is a genuine Sandbox completed transaction matching the configured price and user.

## Client call

Call `paddle-checkout` with the signed-in user's Supabase session and body:
`{"packageKey":"coins_100"}`

Open the returned `checkoutUrl` in the app/browser. The wallet is credited only after the signed `transaction.completed` webhook arrives.

## Current limits / remaining work

- The Sandbox product/price IDs, API key, notification secret and approved checkout domain must be supplied from the Paddle account.
- No real checkout has been created or paid in this code preparation.
- The Profile screen now shows the wallet balance, launches the `coins_100` Sandbox checkout, and refreshes the balance when the app returns to the foreground. The `coins_100` package must exist in `PADDLE_COIN_PACKAGES`.
- Subscriptions are not included in this coin top-up flow.
- Live mode requires a separate review, production credentials, live products/prices, end-to-end test, and explicit approval. Do not change `PADDLE_ENVIRONMENT` to `live` in this Sandbox-only release.
