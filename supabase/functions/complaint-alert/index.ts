// Emails each new customer complaint to the Help and support address in Settings
// (email_routing_directory.helpSupport). Called by the database when a complaint
// is saved, and every 15 minutes to retry any that could not be sent. Both calls
// carry the private key from schedule_operations.sql; nothing else is accepted.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isMailConfigured, sendMail } from '../_shared/mail.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Mirrors src/utils/complaints.ts.
const CATEGORY_LABELS: Record<string, string> = {
  order_not_arrived: 'Order did not arrive',
  missing_or_wrong_meal: 'Missing or wrong meal',
  quality_issue: 'Food quality',
  quality: 'Food quality',
  other: 'Something else',
  general: 'Something else',
};

const sast = (iso: string) =>
  new Date(iso).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg', dateStyle: 'medium', timeStyle: 'short' });

interface Complaint {
  id: string;
  attempts: number;
  ticket_ref: string;
  category: string;
  body: string;
  created_at: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  company_name: string | null;
  order_number: string | null;
  delivery_date: string | null;
}

const row = (label: string, value: unknown) =>
  `<tr><th style="text-align:left;background:#f3f3f3;padding:6px 10px;width:150px">${esc(label)}</th><td style="padding:6px 10px">${esc(value)}</td></tr>`;

function render(c: Complaint): { subject: string; html: string } {
  const label = CATEGORY_LABELS[c.category] ?? c.category;
  const subject = `Complaint ${c.ticket_ref}: ${label}${c.company_name ? ` (${c.company_name})` : ''}`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px">
<h1 style="font-size:18px">New customer complaint ${esc(c.ticket_ref)}</h1>
<table cellspacing="0" style="border-collapse:collapse;border:1px solid #ddd">
${row('Problem', label)}
${row('Received', sast(c.created_at))}
${row('Customer', c.customer_name || 'Not given')}
${row('Email', c.customer_email || 'Not available')}
${row('Phone', c.customer_phone || 'Not given')}
${row('Company', c.company_name || 'None')}
${row('Order', c.order_number ? `${c.order_number}, delivery ${c.delivery_date ?? ''}` : 'Not about one order')}
</table>
<h2 style="font-size:15px">What the customer wrote</h2>
<p style="white-space:pre-wrap;border-left:3px solid #999;padding-left:10px">${esc(c.body)}</p>
<p>Reply to this email to answer the customer. Then mark it resolved in the admin portal: Reports, Issues.</p>
</body></html>`;
  return { subject, html };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const secret = req.headers.get('x-cron-secret');
  const { data: ok } = secret ? await db.rpc('verify_manifest_secret', { p_secret: secret }) : { data: false };
  if (ok !== true) return json({ error: 'Not allowed' }, 401);

  const { data: setting } = await db
    .from('platform_settings')
    .select('setting_value')
    .eq('setting_key', 'email_routing_directory')
    .maybeSingle();
  const to = (setting?.setting_value as { helpSupport?: string } | null)?.helpSupport?.trim();

  const { data: due, error } = await db.rpc('claim_complaint_alerts');
  if (error) return json({ error: error.message }, 500);
  const complaints = (due ?? []) as Complaint[];

  const mark = (id: string, fields: Record<string, unknown>) =>
    db.from('customer_complaints').update({ ...fields, alert_claimed_at: null }).eq('id', id);

  let sent = 0;
  for (const c of complaints) {
    if (!to) {
      await mark(c.id, { alert_status: 'not sent: no Help and support address in Settings' });
      continue;
    }
    if (!isMailConfigured()) {
      await mark(c.id, { alert_status: 'not sent: email is not configured' });
      continue;
    }
    try {
      const { subject, html } = render(c);
      await sendMail({ to, subject, html, replyTo: c.customer_email || undefined });
      await mark(c.id, { alert_sent_at: new Date().toISOString(), alert_status: `sent to ${to}` });
      sent += 1;
    } catch (e) {
      await mark(c.id, {
        alert_attempts: (c.attempts ?? 0) + 1,
        alert_status: `not sent: ${String((e as Error)?.message ?? e).slice(0, 150)}`,
      });
    }
  }

  return json({ checked: complaints.length, sent });
});
