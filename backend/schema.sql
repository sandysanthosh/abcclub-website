create table public.abcclub_membership_submissions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  age integer not null check (age between 18 and 34),
  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  email text not null check (char_length(email) between 3 and 254),
  city text not null check (char_length(city) between 1 and 100),
  profession text not null check (char_length(profession) between 1 and 150),
  company text not null default '' check (char_length(company) <= 150),
  industry text not null check (industry in ('tech','retail','finance','health','manufacturing','services')),
  years_in_business text not null check (years_in_business in ('0-1','1-3','3-5','5+')),
  consent_at timestamptz not null default now(),
  consent_version text not null default 'abc-starwalt-v1' check (consent_version = 'abc-starwalt-v1'),
  email_notified_at timestamptz,
  email_message_id text
);
alter table public.abcclub_membership_submissions enable row level security;
revoke all on public.abcclub_membership_submissions from public, anon, authenticated;
grant select, insert, update on public.abcclub_membership_submissions to service_role;
create index abcclub_submissions_pending_idx on public.abcclub_membership_submissions (created_at) where email_notified_at is null;
create index abcclub_submissions_recent_email_idx on public.abcclub_membership_submissions (email, created_at);
create index abcclub_submissions_recent_mobile_idx on public.abcclub_membership_submissions (mobile, created_at);
create function public.abcclub_accept_submission_v1(p jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare req_id uuid := (p->>'id')::uuid;
begin
  if p->>'consent_version' is distinct from 'abc-starwalt-v1' then
    raise exception 'CONSENT_REQUIRED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(872934612);
  if exists (select 1 from public.abcclub_membership_submissions where id=req_id) then
    return jsonb_build_object('accepted',true,'id',req_id);
  end if;
  if (select count(*) from public.abcclub_membership_submissions where created_at > now() - interval '1 hour') >= 100
     or (select count(*) from public.abcclub_membership_submissions where email=p->>'email' and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.abcclub_membership_submissions where mobile=p->>'mobile' and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.abcclub_membership_submissions
    (id,full_name,age,mobile,email,city,profession,company,industry,years_in_business,consent_version)
    values (req_id,p->>'full_name',(p->>'age')::integer,p->>'mobile',p->>'email',p->>'city',p->>'profession',coalesce(p->>'company',''),p->>'industry',p->>'years_in_business',p->>'consent_version');
  return jsonb_build_object('accepted',true,'id',req_id);
end;
$$;
revoke all on function public.abcclub_accept_submission_v1(jsonb) from public, anon, authenticated;
grant execute on function public.abcclub_accept_submission_v1(jsonb) to service_role;