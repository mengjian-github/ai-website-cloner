// Shipsite's production relay posts this site's live payment events here, signed with
// OWNER_RELAY_SECRET, so entitlements stay correct on hosts that cannot see them. This
// module is the site's own code: the site's project id, its production host, the approved
// prices and one key. It never creates a business record on its own — probing it must be
// provably harmless (see the probe branch in payments.mjs).

import { payments } from './payments.mjs';

/** The project this relay serves and the one host it answers for. */
export const RELAY_PROJECT = 'prj_ed50f0ff-b98';
export const RELAY_HOST = 'aiwebsitecloner.net';

/**
 * Signed-Stripe headers for one event, so a local test can exercise the exact code path
 * the relay serves without a network. Not a credential; no live secret exists here.
 */
export async function signedRelayHeaders(rawBody, { secret, at }) {
  const t = Math.floor(at ?? Date.now() / 1000);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${rawBody}`)),
  );
  return {
    'stripe-signature': `t=${t},v1=${Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')}`,
    'content-type': 'application/json',
  };
}

/**
 * Route /api/pay/relay. `request` is the incoming Request; `context` is the worker's
 * usual route context with env, sql and origin. The handler answers:
 *   204 + X-Shipsite-Relay-Host for a verified probe,
 *   403 without a secret, with a stale or wrong signature, or on any mismatch,
 *   and then the same verified fulfillment as /api/pay/webhook.
 */
export async function handleRelay(request, context) {
  return payments({ ...context, path: '/api/pay/relay', method: 'POST', r: request });
}
