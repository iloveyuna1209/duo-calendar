-- 0008: Native Supabase pg_cron + pg_net + Vault Nightly AI Scene Scheduler
-- Zero secrets hardcoded in SQL: reads `supabase_url` and `cron_secret` from Supabase Vault.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Internal-only trigger helper (revoked from anon/authenticated/public so PostgREST cannot call it)
create or replace function public.trigger_tomorrow_scenes(target_date text default null)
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

  v_body := case
    when target_date is not null and target_date ~ '^\d{4}-\d{2}-\d{2}$'
      then jsonb_build_object('entry_date', target_date)
    else '{}'::jsonb
  end;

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

revoke all on function public.trigger_tomorrow_scenes(text) from public;
revoke all on function public.trigger_tomorrow_scenes(text) from anon;
revoke all on function public.trigger_tomorrow_scenes(text) from authenticated;
grant execute on function public.trigger_tomorrow_scenes(text) to service_role;

-- Schedule daily at 14:00 UTC (22:00 Asia/Taipei) idempotently
do $$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'duo-calendar-pregenerate-tomorrow'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'duo-calendar-pregenerate-tomorrow',
    '0 14 * * *',
    'select public.trigger_tomorrow_scenes();'
  );
end;
$$;
