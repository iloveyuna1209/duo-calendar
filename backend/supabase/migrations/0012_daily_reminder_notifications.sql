-- 0012: Custom Daily Reminder Time, Anniversary/Birthday Alerts & Milestone Unlock Push
-- Adds per-user reminder preferences, idempotency log table, and a 5-minute pg_cron dispatcher.

alter table public.profiles
  add column if not exists daily_reminder_enabled boolean not null default true,
  add column if not exists daily_reminder_time text not null default '08:30'
    check (daily_reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- Prevent duplicate notifications per (user, local date, notification kind)
create table if not exists public.scheduled_notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  notify_date date not null,
  kind text not null check (kind in ('daily_morning', 'special_day', 'milestone')),
  created_at timestamptz not null default now(),
  unique (user_id, notify_date, kind)
);

create index if not exists idx_sched_notif_date
  on public.scheduled_notification_logs (notify_date, user_id);

alter table public.scheduled_notification_logs enable row level security;
grant all privileges on table public.scheduled_notification_logs to service_role;

-- Vault-backed internal trigger helper (revoked from public/anon/authenticated)
create or replace function public.trigger_daily_reminders()
returns bigint
language plpgsql
security definer
set search_path = public, extensions, net, vault
as $$
declare
  v_url text;
  v_secret text;
  v_request_id bigint;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'supabase_url'
  limit 1;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'cron_secret'
  limit 1;

  if v_url is null or v_secret is null then
    raise exception 'Missing Vault secrets: supabase_url or cron_secret';
  end if;

  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/schedule-daily-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  ) into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function public.trigger_daily_reminders() from public;
revoke all on function public.trigger_daily_reminders() from anon;
revoke all on function public.trigger_daily_reminders() from authenticated;
grant execute on function public.trigger_daily_reminders() to service_role;

-- Check every 5 minutes so each user receives notifications at their own chosen HH:MM
do $$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'duo-calendar-daily-reminders'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'duo-calendar-daily-reminders',
    '*/5 * * * *',
    'select public.trigger_daily_reminders();'
  );
end;
$$;
