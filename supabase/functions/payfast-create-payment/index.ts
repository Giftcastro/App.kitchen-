// Creates pending orders through create_checkout() and returns a signed PayFast URL.
// The caller's JWT is forwarded, so the database sees the real customer.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildQuery, isSandbox, payfastHost, Pair, signPairs } from '../_shared/payfast.ts';
import { sendOrderConfirmations } from '../_shared/orderConfirmation.ts';

// Set ALLOWED_ORIGIN when the web app has a real domain.
const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const merchantId = Deno.env.get('PAYFAST_MERCHANT_ID');
  const merchantKey = Deno.env.get('PAYFAST_MERCHANT_KEY');
  const passphrase = Deno.env.get('PAYFAST_PASSPHRASE') ?? '';
  const sandbox = isSandbox(Deno.env.get('PAYFAST_SANDBOX'));
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  if (!merchantId || !merchantKey) return json({ error: 'Payments are not configured' }, 503);

  const authorization = req.headers.get('Authorization');
  if (!authorization) return json({ error: 'Sign in to place an order' }, 401);

  let cart: unknown;
  try {
    cart = await req.json();
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  const { data, error } = await supabase.rpc('create_checkout', { p_cart: cart });
  if (error) {
    // 22023 and 42501 carry messages written for customers; anything else stays private.
    const safe = error.code === '22023' || error.code === '42501' || error.code === 'P0001';
    console.error('create_checkout failed', error.code);
    return json({ error: safe ? error.message : 'Unable to start checkout' }, 400);
  }

  // v28: discounts covered the whole checkout. create_checkout has already confirmed the
  // orders, so there is nothing to sign and PayFast is never involved.
  if (data.covered === true && Number(data.amount) === 0) {
    const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    const { data: order } = await admin
      .from('orders')
      .select('payment_reference')
      .eq('payment_intent_id', data.intentId)
      .limit(1)
      .maybeSingle();
    await sendOrderConfirmations(admin, data.intentId, { reference: order?.payment_reference ?? data.intentId, covered: true });
    return json({ intentId: data.intentId, amount: 0, orderNumbers: data.orderNumbers, covered: true });
  }

  // Where PayFast's "back" buttons send the browser. Phones use the kitchenco:// link via
  // payfast-return. A web browser cannot open that link, so it returns to the web app
  // instead, but only to an origin on the allowlist (localhost only while in sandbox),
  // so this can never be used to redirect someone to another site. The return page
  // proves nothing about payment; only payfast-itn marks orders paid.
  const origin = req.headers.get('Origin') ?? '';
  const webOrigins = (Deno.env.get('ALLOWED_ORIGIN') ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => o && o !== '*');
  const isLocalDev = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin);
  const webReturn = origin && (webOrigins.includes(origin) || (sandbox && isLocalDev)) ? origin : null;
  const returnTo = (result: 'success' | 'cancel') =>
    webReturn
      ? `${webReturn}/payment-complete.html?result=${result}`
      : `${supabaseUrl}/functions/v1/payfast-return?result=${result}`;

  const amount = Number(data.amount).toFixed(2);
  const pairs: Pair[] = [
    ['merchant_id', merchantId],
    ['merchant_key', merchantKey],
    ['return_url', returnTo('success')],
    ['cancel_url', returnTo('cancel')],
    ['notify_url', `${supabaseUrl}/functions/v1/payfast-itn`],
    ['email_address', data.email ?? ''],
    ['m_payment_id', data.intentId],
    ['amount', amount],
    ['item_name', 'Your Kitchen Co. lunch order'],
  ];
  const signature = signPairs(pairs, passphrase);
  // Shows in the function logs which PayFast environment and account were used (no secrets).
  console.log(`PayFast ${sandbox ? 'sandbox' : 'live'}, merchant ${merchantId.slice(0, 3)}…${merchantId.slice(-2)}`);
  const redirectUrl = `https://${payfastHost(sandbox)}/eng/process?${buildQuery(pairs)}&signature=${signature}`;

  return json({ intentId: data.intentId, amount: Number(amount), orderNumbers: data.orderNumbers, redirectUrl });
});
