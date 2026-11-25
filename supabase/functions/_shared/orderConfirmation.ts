// The customer's receipt and the billing copy, sent once an order is confirmed: by PayFast's
// notification (payfast-itn) or, when discounts cover everything, by checkout itself
// (payfast-create-payment, v28). A mail failure never undoes or repeats a confirmation.
import { isMailConfigured, sendMail } from './mail.ts';

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface ConfirmationOptions {
  /** PayFast's payment id, or the COVERED- reference of a checkout with nothing to pay. */
  reference: string;
  /** True when discounts covered the whole checkout and nothing was paid. */
  covered?: boolean;
}

/** `db` must be a service-role client: it reads the customer, their orders and the email routing. */
// deno-lint-ignore no-explicit-any
export async function sendOrderConfirmations(db: any, intentId: string, { reference, covered = false }: ConfirmationOptions) {
  if (!isMailConfigured()) {
    console.error('Order confirmation not sent: email is not configured');
    return;
  }
  try {
    const [{ data: intent }, { data: orders }, { data: settings }] = await Promise.all([
      db.from('payment_intents').select('user_id, amount').eq('id', intentId).maybeSingle(),
      db
        .from('orders')
        .select('order_number, tax_invoice_number, delivery_date_formatted, company_name_snapshot, total_amount')
        .eq('payment_intent_id', intentId)
        .order('target_delivery_date'),
      db.from('platform_settings').select('setting_value').eq('setting_key', 'email_routing_directory').maybeSingle(),
    ]);
    const { data: customer } = await db.from('profiles').select('full_name, email').eq('id', intent?.user_id).maybeSingle();
    const directory = settings?.setting_value ?? {};
    const amount = `R ${Number(intent?.amount ?? 0).toFixed(2)}`;
    const rows = (orders ?? [])
      .map(
        // deno-lint-ignore no-explicit-any
        (o: any) =>
          `<tr><td>${esc(o.order_number)}</td><td>${esc(o.tax_invoice_number)}</td><td>${esc(o.delivery_date_formatted)}</td><td>R ${Number(o.total_amount).toFixed(2)}</td></tr>`
      )
      .join('');
    const totalLine = covered
      ? `<b>Total: ${amount}. Covered in full by company benefits; nothing was paid.</b><br>Reference: ${esc(reference)}`
      : `<b>Total paid: ${amount}</b><br>PayFast reference: ${esc(reference)}`;
    const details = `<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px">
<tr><th align="left">Order</th><th align="left">Invoice</th><th align="left">Delivery</th><th align="left">Amount</th></tr>${rows}</table>
<p>${totalLine}</p>`;

    if (customer?.email) {
      await sendMail({
        to: customer.email,
        replyTo: directory.helpSupport,
        subject: covered ? 'Your Kitchen Co. order confirmed (covered by your company)' : `Your Kitchen Co. payment confirmed: ${amount}`,
        html: covered
          ? `<p>Hi ${esc(customer.full_name ?? 'there')},</p><p>Your company's discounts cover these meals in full, so there was nothing to pay. Your lunch is scheduled.</p>${details}`
          : `<p>Hi ${esc(customer.full_name ?? 'there')},</p><p>Thank you. Your payment has been received and your lunch is scheduled.</p>${details}`,
      });
    }
    if (directory.billingInvoices) {
      await sendMail({
        to: directory.billingInvoices,
        subject: covered ? `Order covered by company benefits (${esc(reference)})` : `Payment received: ${amount} (${esc(reference)})`,
        html: `<p>Customer: ${esc(customer?.full_name)} (${esc(customer?.email)})<br>Company: ${esc(orders?.[0]?.company_name_snapshot)}</p>${details}`,
      });
    }
  } catch (e) {
    console.error('Order confirmation failed', e instanceof Error ? e.name : 'unknown');
  }
}
