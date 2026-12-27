// Leeg: de app bewaart alles alleen op dit toestel. Ingevuld: de app werkt met de groep via Supabase.
// Alleen de publieke sleutel (publishable of anon) mag hier staan, nooit de secret- of service_role-sleutel.
//   export const SUPABASE = { url: 'https://....supabase.co', key: '...', push: '...' };
// `push` is de publieke VAPID-sleutel voor meldingen. Zonder die sleutel is er geen knop voor meldingen.
export const SUPABASE = { url: 'https://rsvpqhtjbavjwpsxutqq.supabase.co', key: 'sb_publishable_ar-YjH1plJrG4baRWnOKvw_ZkoTGyYx', push: 'BCso_Y-SVek1IEoV_mKxPqvns7c0-vxsk8uwVs_XAkOWz3v1BHZa5fu07mrUzeh-VOskE5vvORKSDa0QkZxcI4Y' };
