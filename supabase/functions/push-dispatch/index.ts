// Sends Kitchen Messages to customers' phones and browsers as push notifications.
// Called by the database (migration_v18) whenever a message is written. The call
// carries the private key from schedule_operations.sql; nothing else is accepted.
//
// Phones: Expo push service. Optional secret EXPO_ACCESS_TOKEN if push security is on.
// Browsers: Web Push. Needs secrets WEB_PUSH_PUBLIC_KEY, WEB_PUSH_PRIVATE_KEY and
// WEB_PUSH_CONTACT (for example mailto:kitchen@yourdomain). Without them browser
// devices are skipped and phones still receive messages.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { pushTargetUrl } from '../_shared/pushTarget.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

interface Delivery {
  message_id: string;
  title: string;
  body: string;
  delivery_date: string | null;
  user_id: string;
  order_id: string | null;
  platform: 'ios' | 'android' | 'web';
  token: string;
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } } | null;
}

const payloadFor = (d: Delivery) => {
  const data = {
    messageId: d.message_id,
    orderId: d.order_id ?? undefined,
    deliveryDate: d.delivery_date ?? undefined,
  };
  return { title: d.title, body: d.body, data: { ...data, url: pushTargetUrl(data) } };
};

async function sendExpo(deliveries: Delivery[]): Promise<{ sent: number; dead: string[] }> {
  const dead: string[] = [];
  let sent = 0;
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  for (let i = 0; i < deliveries.length; i += 100) {
    const batch = deliveries.slice(i, i + 100);
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(
        batch.map((d) => ({
          to: d.token,
          sound: 'default',
          channelId: 'kitchen-messages',
          priority: 'high',
          ...payloadFor(d),
        }))
      ),
    });
    if (!res.ok) {
      console.error('Expo push failed', res.status, await res.text());
      continue;
    }
    const out = await res.json();
    (out.data ?? []).forEach((ticket: any, idx: number) => {
      if (ticket.status === 'ok') sent++;
      else if (ticket.details?.error === 'DeviceNotRegistered') dead.push(batch[idx].token);
      else console.warn('Expo ticket error', ticket.message);
    });
  }
  return { sent, dead };
}

async function sendWeb(deliveries: Delivery[]): Promise<{ sent: number; dead: string[]; skipped: number }> {
  const publicKey = Deno.env.get('WEB_PUSH_PUBLIC_KEY');
  const privateKey = Deno.env.get('WEB_PUSH_PRIVATE_KEY');
  const contact = Deno.env.get('WEB_PUSH_CONTACT');
  if (!publicKey || !privateKey || !contact) return { sent: 0, dead: [], skipped: deliveries.length };
  webpush.setVapidDetails(contact, publicKey, privateKey);

  const dead: string[] = [];
  let sent = 0;
  await Promise.all(
    deliveries.map(async (d) => {
      if (!d.subscription) return;
      try {
        await webpush.sendNotification(d.subscription, JSON.stringify(payloadFor(d)), { TTL: 6 * 3600, urgency: 'high' });
        sent++;
      } catch (err: any) {
        // 404 and 410: the browser unsubscribed or the subscription expired.
        if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(d.token);
        else console.warn('Web push failed', err?.statusCode, err?.body ?? String(err));
      }
    })
  );
  return { sent, dead, skipped: 0 };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const secret = req.headers.get('x-cron-secret');
  const { data: ok } = secret ? await db.rpc('verify_manifest_secret', { p_secret: secret }) : { data: false };
  if (ok !== true) return json({ error: 'Not allowed' }, 401);

  const { data, error } = await db.rpc('claim_push_deliveries');
  if (error) {
    console.error('claim_push_deliveries failed', error);
    return json({ error: 'Could not load messages' }, 500);
  }
  const claimed = (data ?? []) as (Omit<Delivery, 'platform' | 'token'> & { platform: Delivery['platform'] | null; token: string | null })[];
  // Every claimed message is marked done, including those nobody had a device for.
  const messageIds = new Set<string>(claimed.map((r) => r.message_id));
  const rows = claimed.filter((r): r is Delivery => Boolean(r.token && r.platform));

  const phones = rows.filter((r) => r.platform !== 'web');
  const browsers = rows.filter((r) => r.platform === 'web');
  const [expo, web] = await Promise.all([sendExpo(phones), sendWeb(browsers)]);

  if (messageIds.size > 0) {
    const { error: finishError } = await db.rpc('finish_push_deliveries', {
      p_message_ids: [...messageIds],
      p_dead_tokens: [...expo.dead, ...web.dead],
    });
    if (finishError) console.error('finish_push_deliveries failed', finishError);
  }

  return json({
    messages: messageIds.size,
    phonesSent: expo.sent,
    browsersSent: web.sent,
    browsersSkipped: web.skipped,
    removedDevices: expo.dead.length + web.dead.length,
  });
});
