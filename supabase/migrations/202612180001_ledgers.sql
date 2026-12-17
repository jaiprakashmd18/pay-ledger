create table public.ledgers (
 owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 contents jsonb not null default '{"items":[],"limits":{}}'::jsonb,
 constraint ledger_shape check (jsonb_typeof(contents)='object'
   and contents ?& array['items','limits'] and jsonb_typeof(contents->'items')='array'
   and jsonb_typeof(contents->'limits')='object' and octet_length(contents::text)<=1500000)
);
alter table public.ledgers enable row level security;
revoke all on public.ledgers from public, anon, authenticated;
grant select, insert(owner), update(contents,revision) on public.ledgers to authenticated;
create policy private_read on public.ledgers for select to authenticated using ((select auth.uid())=owner);
create policy private_create on public.ledgers for insert to authenticated with check ((select auth.uid())=owner);
create policy private_update on public.ledgers for update to authenticated using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
