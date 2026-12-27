// Leeg: de app bewaart alles alleen op dit toestel. Ingevuld: de app werkt met de groep via Supabase.
// Alleen de publieke sleutel (publishable of anon) mag hier staan, nooit de secret- of service_role-sleutel.
//   export const SUPABASE = { url: 'https://....supabase.co', key: '...', push: '...' };
// `push` is de publieke VAPID-sleutel voor meldingen. Zonder die sleutel is er geen knop voor meldingen.
export const SUPABASE = null;
