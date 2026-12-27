-- Losse commando's voor de beheerder, uit te voeren in de SQL Editor van Supabase.
-- Kopieer alleen het blok dat je nodig hebt. Vul codes en wachtwoorden daar in, nooit in dit bestand: de repo is openbaar.

-- Groep aanmaken. Het resultaat is de groepscode voor je vrienden.
insert into private.groups (name, code)
values ('Aurelius tribe', left(replace(gen_random_uuid()::text, '-', ''), 20)) returning code;

-- Groepscode opzoeken.
select name, code from private.groups;

-- Groepscode vervangen, bijvoorbeeld als hij is uitgelekt. Wie al lid is, blijft lid.
update private.groups set code = left(replace(gen_random_uuid()::text, '-', ''), 20)
where name = 'Aurelius tribe' returning code;

-- Iemand uit de groep halen. Oude maanden blijven staan. Vervang daarna ook de groepscode, anders kan die persoon terug.
update public.members set "leftAt" = now() where name = 'NAAM' and "leftAt" is null returning id, name;

-- Nieuw wachtwoord instellen en overal uitloggen. Vul de gebruikersnaam op één plek en het wachtwoord op één plek in.
with u as (
  update auth.users set encrypted_password = extensions.crypt('NIEUW_WACHTWOORD', extensions.gen_salt('bf'))
  where split_part(email, '@', 1) = lower('GEBRUIKERSNAAM') returning id
)
delete from auth.sessions where user_id in (select id from u);

-- Testaccounts en testgroep opruimen (zie supabase/checks/live.js).
delete from auth.users where email like 'rlstest-%';
delete from private.groups where name = 'Test';

-- Meldingen instellen (eenmalig). De sleutels maak je op je eigen computer met: npx web-push@3.6.7 generate-vapid-keys
--  1. Edge Functions > nieuwe functie `send-push`, plak supabase/functions/send-push/index.ts en zet "Verify JWT" uit.
--  2. Edge Functions > Secrets: VAPID_PUBLIC, VAPID_PRIVATE en PUSH_SECRET (een lang willekeurig wachtwoord).
--  3. Database > Webhooks: tabel pushes, alleen Insert, type Edge Function `send-push`, extra header x-push-secret met PUSH_SECRET.
--  4. Zet alleen VAPID_PUBLIC als `push` in js/config.js.
