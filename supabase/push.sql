-- Treues Stück: Tabellen und Zeitplan für Mitteilungen.
-- Einmal im Supabase-Dashboard unter "SQL Editor" ausführen.

-- Geräte, die Mitteilungen bekommen. Zugriff nur über die Funktion "push".
create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tz text,
  created_at timestamptz not null default now()
);
-- Der geheime Push-Schlüssel. Wird von der Funktion beim ersten Aufruf erzeugt.
create table if not exists public.push_config (
  id int primary key check (id = 1),
  public_key text not null,
  private_key text not null
);
-- Ende der laufenden Pause je Nutzer.
create table if not exists public.push_rest (
  user_id uuid primary key references auth.users (id) on delete cascade,
  end_ts bigint not null default 0
);
-- Merkt sich, welche Mitteilung an welchem Tag schon verschickt wurde.
create table if not exists public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  day text not null,
  primary key (user_id, kind, day)
);

-- Zeilenschutz an, ohne Regeln: Die App selbst kommt an diese Tabellen nicht heran, nur die Funktion.
alter table public.push_subs enable row level security;
alter table public.push_config enable row level security;
alter table public.push_rest enable row level security;
alter table public.push_log enable row level security;
grant all on public.push_subs, public.push_config, public.push_rest, public.push_log to service_role;
grant select on public.app_state to service_role;

-- Zeitplan: alle 15 Minuten prüft die Funktion, bei wem eine Mitteilung fällig ist (17:45 und 20:00 Uhr Ortszeit).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname = 'treues-stueck-stuendlich';
select cron.schedule(
  'treues-stueck-stuendlich',
  '*/15 * * * *',
  $$ select net.http_post(
       url := 'https://kxsukevninvpyvkynxmy.supabase.co/functions/v1/push',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"action": "cron"}'::jsonb
     ); $$
);
