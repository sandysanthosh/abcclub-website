-- No mail is sent until a verified web app URL is configured in Vault.
alter table public.abcclub_membership_submissions
  add column if not exists email_attempt_started_at timestamptz,
  add column if not exists email_delivery_method text;

create or replace function public.abcclub_claim_realtime_mail_v1(p_id uuid)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  signing_key text;
  relay_url text;
  item public.abcclub_membership_submissions%rowtype;
begin
  select decrypted_secret into signing_key from vault.decrypted_secrets where name='abcclub_gmail_hmac';
  select decrypted_secret into relay_url from vault.decrypted_secrets where name='abcclub_gmail_webapp_url';
  if signing_key is null or signing_key !~ '^[a-f0-9]{64}$'
     or relay_url is null or relay_url !~ '^https://script[.]google[.]com/macros/s/[A-Za-z0-9_-]+/exec$' then
    return null;
  end if;
  update public.abcclub_membership_submissions
    set email_attempt_started_at = now()
    where id = p_id and email_notified_at is null
      and consent_version = 'abc-starwalt-v1' and consent_at is not null
      and (email_attempt_started_at is null or email_attempt_started_at < now() - interval '5 minutes')
    returning * into item;
  if not found then return null; end if;
  return jsonb_build_object('signing_key', signing_key, 'relay_url', relay_url, 'record',
     jsonb_build_object('id',item.id,'created_at',item.created_at,'full_name',item.full_name,
       'age',item.age,'mobile',item.mobile,'email',item.email,'city',item.city,'profession',item.profession,
       'company',item.company,'industry',item.industry,'years_in_business',item.years_in_business,
       'consent_at',item.consent_at,'consent_version',item.consent_version));
end;
$$;
revoke all on function public.abcclub_claim_realtime_mail_v1(uuid) from public, anon, authenticated;
grant execute on function public.abcclub_claim_realtime_mail_v1(uuid) to service_role;
