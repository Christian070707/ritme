// Stuurt een melding naar de telefoon als er een rij in `pushes` bijkomt.
// Aangeroepen door een Database Webhook. Zet "Verify JWT" uit: deze functie controleert zelf het geheim in x-push-secret.
// Nodig als Secrets in Supabase: VAPID_PUBLIC, VAPID_PRIVATE en PUSH_SECRET, zie supabase/beheer.sql.
import webpush from 'npm:web-push@3.6.7';

const env = (name: string) => Deno.env.get(name) ?? '';
const key = env('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || '';
const headers = { apikey: key, ...(key.startsWith('eyJ') && { Authorization: `Bearer ${key}` }) };

async function rest(path: string, method = 'GET') {
  const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, { method, headers });
  if (!response.ok) throw new Error(`${method} ${path.split('?')[0]}: ${response.status}`);
  return method === 'GET' ? response.json() : null;
}

async function notify({ id, from, to, text }: Record<string, string>) {
  const [[sender], phones] = await Promise.all([rest(`members?id=eq.${from}&select=name`), rest(`push_subscriptions?member=eq.${to}&select=endpoint,p256dh,auth`)]);
  const message = JSON.stringify({ id, title: sender?.name ?? 'Aurelius tribe', body: text });
  const sent = await Promise.allSettled(phones.map(async ({ endpoint, p256dh, auth }: Record<string, string>) => {
    const { headers, body } = webpush.generateRequestDetails({ endpoint, keys: { p256dh, auth } }, message, {
      TTL: 86400, urgency: 'high',
      vapidDetails: { subject: 'https://christian070707.github.io/ritme/', publicKey: env('VAPID_PUBLIC'), privateKey: env('VAPID_PRIVATE') },
    });
    const response = await fetch(endpoint, { method: 'POST', headers: headers as Record<string, string>, body, redirect: 'manual' });
    // 404 en 410: dit toestel wil geen meldingen meer of bestaat niet meer.
    if (response.status === 404 || response.status === 410) await rest(`push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`, 'DELETE');
    else if (!response.ok) throw new Error(`Meldingsdienst gaf ${response.status}`);
  }));
  for (const s of sent) if (s.status === 'rejected') console.error(s.reason.message); // geen adres of tekst in de logs
}

Deno.serve(async request => {
  const secret = env('PUSH_SECRET');
  if (!secret || request.headers.get('x-push-secret') !== secret) return new Response('Geen toegang', { status: 401 });
  const { type, table, record } = await request.json();
  if (type === 'INSERT' && table === 'pushes') await notify(record);
  return new Response('ok');
});
