create table public.shared_shortlists (
  id text primary key,
  invite_hash bytea not null check (octet_length(invite_hash) = 32)
);

create table public.shared_shortlist_items (
  shortlist_id text not null references public.shared_shortlists (id),
  listing_id text not null check (listing_id ~ '^[a-l]$'),
  primary key (shortlist_id, listing_id)
);

alter table public.shared_shortlists enable row level security;
alter table public.shared_shortlist_items enable row level security;

revoke all on public.shared_shortlists, public.shared_shortlist_items from public, anon, authenticated;
grant select (id) on public.shared_shortlists to anon;
grant select, insert, delete on public.shared_shortlist_items to anon;

create policy "Invite holders can identify their shortlist"
on public.shared_shortlists for select to anon
using (
  invite_hash = sha256(convert_to(
    nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-shortlist-key',
    'UTF8'
  ))
);

-- The subquery runs with the caller's RLS and only sees a list authorized by its invite.
create policy "Invite holders can edit their shortlist items"
on public.shared_shortlist_items for all to anon
using (exists (select 1 from public.shared_shortlists where id = shortlist_id))
with check (exists (select 1 from public.shared_shortlists where id = shortlist_id));
