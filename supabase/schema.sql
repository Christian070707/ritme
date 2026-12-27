-- Aurelius tribe: tabellen en toegangsregels.
-- Eén keer uitvoeren in een leeg Supabase-project (SQL Editor). Gaat er iets mis, dan wordt er niets aangemaakt.
-- Kolomnamen zijn gelijk aan de velden in js/store.js, vandaar de aanhalingstekens.
begin;

-- ---------- groep
-- Het schema `private` is niet bereikbaar via de API. De groepscode is dus nooit op te vragen vanuit de app.
create schema private;
create table private.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique check (length(code) >= 16)
);
alter table private.groups enable row level security;

-- ---------- tabellen
-- Vaste vorm voor id's: ze komen in de HTML terecht en mogen dus geen vreemde tekens bevatten.
create domain public.row_id as text check (value ~ '^[A-Za-z0-9_-]{1,120}$');

create table public.members (
  id uuid primary key references auth.users on delete cascade,
  group_id uuid not null references private.groups,
  name text not null check (length(btrim(name)) between 1 and 24),
  color int not null default 0,
  share boolean not null default false, -- gewicht, doelen en dagtotaal kcal delen
  at bigint not null default 0,
  "leftAt" timestamptz                  -- gevuld: oud-lid, blijft zichtbaar maar kan niets meer
);
create index on public.members (group_id);

create table public.habits (
  id public.row_id primary key,
  member uuid not null references public.members on delete cascade,
  name text not null check (length(name) between 1 and 40),
  freq int not null check (freq between 1 and 7),
  start date not null,
  "end" date,
  at bigint not null default 0,
  unique (id, member)
);

create table public.checks (
  id public.row_id primary key,
  member uuid not null,
  habit public.row_id not null,
  day date not null,
  -- Je kunt alleen je eigen habits afvinken.
  foreign key (habit, member) references public.habits (id, member) on delete cascade,
  -- Eén vinkje per habit per dag, en niemand kan het id van een ander bezet houden.
  check (id = habit || '_' || to_char(day, 'YYYY-MM-DD'))
);
create index on public.checks (habit, member);

create table public.goals (
  id public.row_id primary key,
  member uuid not null references public.members on delete cascade,
  title text not null check (length(title) between 1 and 60),
  target numeric,
  unit text not null default '' check (length(unit) <= 12),
  "from" numeric not null default 0,
  current numeric not null default 0,
  due date,
  done boolean not null default false,
  at bigint not null default 0
);

create table public.lifts (
  id public.row_id primary key,
  member uuid not null references public.members on delete cascade,
  exercise text not null check (length(exercise) between 1 and 30),
  kg numeric not null check (kg > 0),
  reps int not null check (reps > 0),
  date date not null,
  at bigint not null default 0
);

create table public.workouts (
  id public.row_id primary key,
  member uuid not null references public.members on delete cascade,
  sport text not null check (length(sport) between 1 and 30),
  minutes numeric not null default 0 check (minutes >= 0),
  km numeric not null default 0 check (km >= 0),
  date date not null,
  at bigint not null default 0
);

create table public.weights (
  id public.row_id primary key,
  member uuid not null references public.members on delete cascade,
  kg numeric not null check (kg between 25 and 350),
  date date not null,
  at bigint not null default 0,
  -- Het id begint met je eigen lid-id, zodat niemand dat van een ander bezet kan houden.
  check (starts_with(id, member::text || '_'))
);

create table public.food (
  id public.row_id primary key,
  member uuid not null references public.members on delete cascade,
  name text not null check (length(name) between 1 and 40),
  kcal int not null check (kcal >= 0),
  protein numeric not null default 0 check (protein >= 0),
  date date not null,
  at bigint not null default 0
);

-- Doelen voor gewicht en voeding. Los van members, want die tabel leest de hele groep.
create table public.body_goals (
  member uuid primary key references public.members on delete cascade,
  "goalWeight" numeric check ("goalWeight" between 25 and 350),
  "kcalGoal" int check ("kcalGoal" between 1500 and 8000),
  "proteinGoal" numeric check ("proteinGoal" > 0)
);

create table public.pushes (
  id public.row_id primary key,
  "from" uuid not null references public.members on delete cascade,
  "to" uuid not null references public.members on delete cascade,
  text text not null check (length(text) between 1 and 140),
  at bigint not null default 0
);
create index on public.pushes ("from");
create index on public.pushes ("to");

-- Toestellen die meldingen willen. Het adres is geheim, dus de app kan deze tabel niet lezen, ook niet je eigen rijen.
-- Alleen adressen van bekende meldingsdiensten: de server stuurt er later zelf verzoeken heen.
create table public.push_subscriptions (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  member uuid not null references public.members on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100)
);
create index on public.push_subscriptions (member);

-- ---------- hulpfuncties
-- `security definer` betekent: draait met de rechten van de beheerder. Nodig omdat een regel op members
-- anders zichzelf zou aanroepen. Ze geven alleen iets terug over de groep van wie is ingelogd.

-- De groep van wie is ingelogd, of leeg voor buitenstaanders en oud-leden.
create function private.my_group() returns uuid
language sql stable security definer set search_path = '' as $$
  select group_id from public.members where id = auth.uid() and "leftAt" is null
$$;
-- Iedereen in mijn groep, ook oud-leden.
create function private.group_members() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where group_id = private.my_group()
$$;
-- Wie in mijn groep gewicht, doelen en dagtotaal deelt.
create function private.sharing_members() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where group_id = private.my_group() and share
$$;
-- Wie in mijn groep een push kan krijgen.
create function private.active_members() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where group_id = private.my_group() and "leftAt" is null
$$;

-- ---------- rechten
-- Eerst alles dicht, daarna alleen open wat nodig is. `anon` is iedereen die niet is ingelogd.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

grant select on public.members to authenticated;
grant update (name, color, share) on public.members to authenticated; -- niet je groep of je vertrek
grant select, insert, update, delete on
  public.habits, public.checks, public.goals, public.lifts, public.workouts,
  public.weights, public.food, public.body_goals to authenticated;
grant select, insert on public.pushes to authenticated;

-- Alleen voor de serverfunctie send-push, die met de geheime sleutel werkt.
grant select on public.members to service_role;
grant select, delete on public.push_subscriptions to service_role;

-- ---------- toegangsregels (RLS)
alter table public.push_subscriptions enable row level security; -- geen regels: niemand kan er direct bij
alter table public.members enable row level security;
create policy lezen on public.members for select to authenticated
  using (id = (select auth.uid()) or group_id = (select private.my_group()));
create policy wijzigen on public.members for update to authenticated
  using (id = (select auth.uid()) and (select private.my_group()) is not null)
  with check (id = (select auth.uid()));

alter table public.pushes enable row level security;
create policy lezen on public.pushes for select to authenticated
  using ("from" in (select private.group_members()));
create policy toevoegen on public.pushes for insert to authenticated
  with check ("from" = (select auth.uid()) and "to" in (select private.active_members()));

do $$
declare
  t text;
  mine constant text := 'member = (select auth.uid()) and (select private.my_group()) is not null';
begin
  foreach t in array array['habits', 'checks', 'goals', 'lifts', 'workouts', 'weights', 'food', 'body_goals'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Lezen: je eigen rijen, en die van je groep. Gewicht en doelen alleen van wie deelt.
    -- Voeding leest niemand anders, ook niet met delen aan: vrienden krijgen alleen een som via food_totals().
    execute format('create policy lezen on public.%I for select to authenticated using (member = (select auth.uid())%s)', t,
      case when t = 'food' then '' when t in ('weights', 'body_goals') then ' or member in (select private.sharing_members())'
        else ' or member in (select private.group_members())' end);
    execute format('create policy toevoegen on public.%I for insert to authenticated with check (%s)', t, mine);
    execute format('create policy wijzigen on public.%I for update to authenticated using (%s) with check (%s)', t, mine, mine);
    execute format('create policy verwijderen on public.%I for delete to authenticated using (%s)', t, mine);
    if t not in ('checks', 'body_goals') then execute format('create index on public.%I (member)', t); end if;
  end loop;
end $$;

-- ---------- lid worden en vertrekken
create function public.join_group(p_code text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Log eerst in'; end if;
  select id into g from private.groups where code = lower(btrim(p_code));
  if g is null then raise exception 'Deze groepscode klopt niet'; end if;
  insert into public.members (id, group_id, name, at)
    values (auth.uid(), g, btrim(p_name), (extract(epoch from now()) * 1000)::bigint)
    on conflict (id) do update set "leftAt" = null, name = excluded.name
    where public.members.group_id = excluded.group_id;
  if not found then raise exception 'Je zit al in een andere groep'; end if;
end $$;

create function public.leave_group() returns void
language sql security definer set search_path = '' as $$
  update public.members set "leftAt" = now() where id = auth.uid() and "leftAt" is null
$$;
revoke all on function public.join_group(text, text), public.leave_group() from public, anon;
grant execute on function public.join_group(text, text), public.leave_group() to authenticated;

-- Wat vrienden die delen op een dag in totaal aten, zonder wat het was.
create function public.food_totals(p_day date) returns table (member uuid, kcal bigint)
language sql stable security definer set search_path = '' as $$
  select f.member, sum(f.kcal) from public.food f
  where f.date = p_day and f.member in (select private.sharing_members()) group by f.member
$$;
revoke all on function public.food_totals(date) from public, anon;
grant execute on function public.food_totals(date) to authenticated;

-- Meldingen aan of uit voor dit toestel. Logt iemand anders in op hetzelfde toestel, dan verhuist het adres mee.
create function public.save_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_group() is null then raise exception 'Je zit niet in een groep'; end if;
  insert into public.push_subscriptions (endpoint, member, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set member = excluded.member, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
create function public.remove_subscription(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and member = auth.uid()
$$;
revoke all on function public.save_subscription(text, text, text), public.remove_subscription(text) from public, anon;
grant execute on function public.save_subscription(text, text, text), public.remove_subscription(text) to authenticated;

-- ---------- live bijwerken
-- Zonder weights, food en body_goals: bij verwijderen stuurt Supabase het id naar alle luisteraars,
-- zonder naar de toegangsregels te kijken. De app haalt die drie zelf op.
alter publication supabase_realtime add table
  public.members, public.habits, public.checks, public.goals, public.lifts, public.workouts, public.pushes;

commit;
