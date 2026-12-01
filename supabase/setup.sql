-- Treues Stück: eine Zeile pro Nutzer mit allen App-Daten.
-- Einmal im Supabase-Dashboard unter "SQL Editor" ausführen.
create table if not exists public.app_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  core jsonb not null default '{}'::jsonb,
  meals jsonb not null default '[]'::jsonb,
  img text,
  ts bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists "eigene Zeile lesen" on public.app_state;
drop policy if exists "eigene Zeile anlegen" on public.app_state;
drop policy if exists "eigene Zeile ändern" on public.app_state;

create policy "eigene Zeile lesen" on public.app_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Zeile anlegen" on public.app_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene Zeile ändern" on public.app_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.app_state to authenticated;
