-- Optional production worker for Supabase Cron with pg_net and Vault.
-- Enable pg_cron and pg_net, then create two Vault secrets in the dashboard.
-- akiba_origin is the canonical HTTPS origin, with no trailing slash.
-- akiba_cron_secret must match CRON_SECRET on the deployed server.
-- Run this only after deploying the new route. Do not also schedule it on Vercel.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name='akiba_origin'
      AND decrypted_secret ~ '^https://[a-zA-Z0-9.-]+$')
    OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name='akiba_cron_secret'
      AND length(decrypted_secret)>0)
  THEN RAISE EXCEPTION 'Set the AKIBA origin and cron secret in Vault first';
  END IF;
END $$;

SELECT cron.schedule(
  'akiba-ticket-worker',
  '* * * * *',
  $job$
    SELECT net.http_get(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='akiba_origin') || '/api/events/jobs',
      headers := jsonb_build_object('Authorization', 'Bearer ' ||
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='akiba_cron_secret')),
      timeout_milliseconds := 60000
    );
  $job$
);
