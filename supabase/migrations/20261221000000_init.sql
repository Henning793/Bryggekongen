-- Bryggekongen: delt bryggebok for en liten husstand (Henning og far).
-- Hele objektet lagres som jsonb; appen er offline-first og synker med "siste endring vinner".

create table if not exists public.household_members (
  email text primary key
);
comment on table public.household_members is 'E-postadresser som får lese og skrive i bryggeboka.';

create table if not exists public.beers (
  id uuid primary key,
  data jsonb not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now()
);

create table if not exists public.brews (
  id uuid primary key,
  beer_id uuid not null,
  data jsonb not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now()
);

create index if not exists brews_synced_at_idx on public.brews (synced_at);
create index if not exists beers_synced_at_idx on public.beers (synced_at);

-- synced_at settes alltid av serveren, slik at klientene kan hente "alt siden sist".
create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$
begin
  new.synced_at := now();
  return new;
end $$;

drop trigger if exists beers_touch on public.beers;
create trigger beers_touch before insert or update on public.beers
  for each row execute function public.touch_synced_at();
drop trigger if exists brews_touch on public.brews;
create trigger brews_touch before insert or update on public.brews
  for each row execute function public.touch_synced_at();

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.household_members enable row level security;
alter table public.beers enable row level security;
alter table public.brews enable row level security;

drop policy if exists members_read_self on public.household_members;
create policy members_read_self on public.household_members
  for select to authenticated using (public.is_member());

drop policy if exists beers_all on public.beers;
create policy beers_all on public.beers
  for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists brews_all on public.brews;
create policy brews_all on public.brews
  for all to authenticated using (public.is_member()) with check (public.is_member());

-- Legg inn medlemmene (bytt til riktige adresser):
-- insert into public.household_members (email) values ('far@example.com'), ('henning@example.com');

-- Nyere Supabase-prosjekter gir ikke tilgang til nye tabeller automatisk.
-- Innloggede brukere får tilgang her; radene beskyttes fortsatt av reglene over.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.beers, public.brews to authenticated;
grant select on public.household_members to authenticated;
grant execute on function public.is_member() to authenticated;
