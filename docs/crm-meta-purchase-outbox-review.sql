-- Review candidate; not applied. Generate versioned migration using Supabase CLI before release.
begin;
create table public.nexus_crm_meta_purchase_outbox (
 sale_id uuid primary key references public.nexus_sales(id) on delete cascade,
 scope text not null check(scope='meta_purchase_v1'),
 granted boolean not null check(granted=true),
 granted_at timestamptz not null default now(),
 revoked_at timestamptz,
 client_user_agent text not null check(length(client_user_agent) between 1 and 512),
 state text not null default 'pending' check(state in ('pending','sending','sent','uncertain')),
 event_id text unique,
 claimed_at timestamptz,
 sent_at timestamptz
);
alter table public.nexus_crm_meta_purchase_outbox enable row level security;
revoke all on table public.nexus_crm_meta_purchase_outbox from public, anon, authenticated;
grant select,insert,update,delete on table public.nexus_crm_meta_purchase_outbox to service_role;
commit;
