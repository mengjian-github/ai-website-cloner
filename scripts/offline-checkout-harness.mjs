// Local test harness for offline-checkout.json. No network: the mock provider captures
// every request the Worker would send. The live key is read from the environment and
// never printed, written to a file or sent anywhere; without it the harness injects a
// local key, which is why no hosted checkout is ever claimed from here.
// Run: SHIPSITE_OFFLINE_CHECKOUT_KEY=… node --test --import ./scripts/offline-checkout-harness.mjs tests/offline-checkout.test.mjs
// Missing sandbox bindings (a Stripe secret or webhook signing secret) are reported, not
// mocked as real.
if(!process.env.PAYMENT_SECRET_KEY) process.env.PAYMENT_SECRET_KEY=process.env.SHIPSITE_OFFLINE_CHECKOUT_KEY||'sk_test_offline_harness_local';
if(!process.env.PAYMENT_TEST_SECRET_KEY) process.env.PAYMENT_TEST_SECRET_KEY=process.env.SHIPSITE_OFFLINE_CHECKOUT_TEST_KEY||'sk_test_offline_harness_local';
if(!process.env.PAYMENT_WEBHOOK_SECRET) process.env.PAYMENT_WEBHOOK_SECRET='whsec_offline_harness_local';
if(!process.env.PAYMENT_TEST_WEBHOOK_SECRET) process.env.PAYMENT_TEST_WEBHOOK_SECRET='whsec_offline_harness_local';
if(!process.env.OWNER_RELAY_SECRET) process.env.OWNER_RELAY_SECRET='whsec_relay_fixture';
if(!process.env.SHIPSITE_PROJECT_ID) process.env.SHIPSITE_PROJECT_ID='prj_ed50f0ff-b98';
const missing=[];
if(!process.env.SHIPSITE_OFFLINE_CHECKOUT_KEY) missing.push('SHIPSITE_OFFLINE_CHECKOUT_KEY');
if(!process.env.SHIPSITE_OFFLINE_CHECKOUT_TEST_KEY) missing.push('SHIPSITE_OFFLINE_CHECKOUT_TEST_KEY');
if(!process.env.STRIPE_PRICES||!process.env.STRIPE_TEST_PRICES) missing.push('STRIPE_PRICES / STRIPE_TEST_PRICES');
if(missing.length)console.error('[offline-checkout] missing sandbox bindings (reported, not mocked as live): '+missing.join(', '));
