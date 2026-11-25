// Receives PayFast's server-to-server notification. This is the only code path
// that can mark an order paid. PayFast sends no JWT, so verify_jwt is off in
// supabase/config.toml and every request is proven genuine here instead.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isSandbox, parseForm, payfastHost, verifySignature } from '../_shared/payfast.ts';
import { sendOrderConfirmations } from '../_shared/orderConfirmation.ts';

const text = (body: string, status = 200) => new Response(body, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return text('Method not allowed', 405);

  const raw = await req.text();
  let pairs;
  try {
    pairs = parseForm(raw);
  } catch {
    return text('Bad request', 400);
  }
  const data = Object.fromEntries(pairs);
  const passphrase = Deno.env.get('PAYFAST_PASSPHRASE') ?? '';
  const sandbox = isSandbox(Deno.env.get('PAYFAST_SANDBOX'));

  // Check 1: the signature was made with our shared passphrase.
  if (!verifySignature(pairs, passphrase)) {
    console.error('ITN rejected: bad signature');
    return text('Invalid signature', 400);
  }

  // Check 2: the notification is for this merchant account.
  if (data.merchant_id !== Deno.env.get('PAYFAST_MERCHANT_ID')) {
    console.error('ITN rejected: merchant mismatch');
    return text('Invalid merchant', 400);
  }

  // Check 3: the request came from one of PayFast's published hosts. PayFast's own list
  // is the same for sandbox and live: sandbox notifications are sent from the w1w/w2w
  // servers, while sandbox.payfast.co.za itself only resolves to an inbound load balancer.
  const hosts = ['www.payfast.co.za', 'sandbox.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za'];
  const caller = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const allowed = (await Promise.all(hosts.map((h) => Deno.resolveDns(h, 'A').catch(() => [] as string[])))).flat();
  if (!caller || !allowed.includes(caller)) {
    console.error('ITN rejected: unexpected source address');
    return text('Invalid source', 400);
  }

  // Check 4: PayFast itself confirms it sent this exact notification.
  const validation = await fetch(`https://${payfastHost(sandbox)}/eng/query/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: raw,
  });
  if ((await validation.text()).trim() !== 'VALID') {
    console.error('ITN rejected: PayFast did not validate it');
    return text('Not validated', 400);
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Check 5: the database compares the amount with the one it calculated.
  const { data: outcome, error } = await supabase.rpc('confirm_payfast_payment', {
    p_intent: data.m_payment_id,
    p_pf_payment_id: data.pf_payment_id,
    p_amount: Number(data.amount_gross),
    p_status: data.payment_status,
    p_raw: data,
  });

  if (error) {
    // A non-200 response makes PayFast retry later.
    console.error('confirm_payfast_payment failed', error.code);
    return text('Retry', 500);
  }

  console.log('ITN processed', outcome);
  // Only a first successful confirmation sends mail; PayFast's repeats return already_paid.
  if (outcome === 'paid') await sendOrderConfirmations(supabase, data.m_payment_id, { reference: data.pf_payment_id });
  return text('OK');
});
