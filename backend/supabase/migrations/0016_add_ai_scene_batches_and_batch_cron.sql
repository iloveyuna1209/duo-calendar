-- 0016: Multi-user Gemini Batch API tracking table + pg_cron batch submit/collect schedulers
-- Cuts nightly daily illustration API cost by 50% for all users while keeping the 22:00 real-time
-- job as an automatic zero-downtime safety net for late signups or failed batches.

create table if not exists public.ai_scene_batches (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  batch_name text not null unique,
  model_used text not null,
  status text not null default 'submitted'
    check (status in ('submitted', 'succeeded', 'failed', 'expired')),
  request_count int not null default 0,
  succeeded_count int not null default 0,
  request_items jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_ai_scene_batches_status_date
  on public.ai_scene_batches (status, entry_date desc);

alter table public.ai_scene_batches enable row level security;

revoke all on table public.ai_scene_batches from public;
revoke all on table public.ai_scene_batches from anon;
revoke all on table public.ai_scene_batches from authenticated;
grant all on table public.ai_scene_batches to service_role;

-- Internal trigger helper for batch_submit / batch_collect actions via Supabase Vault + pg_net
create or replace function public.trigger_scene_batch_action(
  batch_action text,
  target_date text default null
)
returns bigint
language plpgsql
security definer
set search_path = public, extensions, net, vault
as $$
declare
  v_url text;
  v_secret text;
  v_body jsonb;
  v_request_id bigint;
begin
  if batch_action not in ('batch_submit', 'batch_collect') then
    raise exception 'Invalid batch_action: %', batch_action;
  end if;

  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'supabase_url'
  limit 1;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'cron_secret'
  limit 1;

  if v_url is null or v_secret is null then
    raise exception 'Missing Vault secrets: ensure both "supabase_url" and "cron_secret" exist in vault.secrets';
  end if;

  v_body := jsonb_build_object('action', batch_action);
  if target_date is not null and target_date ~ '^\d{4}-\d{2}-\d{2}$' then
    v_body := v_body || jsonb_build_object('entry_date', target_date);
  end if;

  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/schedule-tomorrow-scenes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body := v_body,
    timeout_milliseconds := 60000
  ) into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function public.trigger_scene_batch_action(text, text) from public;
revoke all on function public.trigger_scene_batch_action(text, text) from anon;
revoke all on function public.trigger_scene_batch_action(text, text) from authenticated;
grant execute on function public.trigger_scene_batch_action(text, text) to service_role;

-- Schedule:
-- 1) 06:00 UTC (14:00 Asia/Taipei): submit multi-user Gemini Batch API job for tomorrow (50% off)
-- 2) Every 30 minutes: poll & collect completed batch jobs (exits in <5ms with 0 API calls if idle)
-- 3) Existing 14:00 UTC (22:00 Asia/Taipei) job remains active as automatic fallback safety net
do $$
declare
  existing_submit_id bigint;
  existing_collect_id bigint;
begin
  select jobid into existing_submit_id
  from cron.job
  where jobname = 'duo-calendar-batch-submit-tomorrow'
  limit 1;
  if existing_submit_id is not null then
    perform cron.unschedule(existing_submit_id);
  end if;

  select jobid into existing_collect_id
  from cron.job
  where jobname = 'duo-calendar-batch-collect'
  limit 1;
  if existing_collect_id is not null then
    perform cron.unschedule(existing_collect_id);
  end if;

  perform cron.schedule(
    'duo-calendar-batch-submit-tomorrow',
    '0 6 * * *',
    'select public.trigger_scene_batch_action(''batch_submit'');'
  );

  perform cron.schedule(
    'duo-calendar-batch-collect',
    '*/30 * * * *',
    'select public.trigger_scene_batch_action(''batch_collect'');'
  );
end;
$$;
