create table public.boutique_catalog(id int primary key check(id=1), content jsonb not null, version int not null default 1);
create table public.boutique_sessions(digest text primary key, expires timestamptz not null);
create table public.boutique_admin(digest text primary key);
create table public.boutique_inquiries(id uuid primary key, name text not null, phone text not null, notes text not null, photo text not null, created_at timestamptz default now());
alter table public.boutique_catalog enable row level security;
alter table public.boutique_sessions enable row level security;
alter table public.boutique_admin enable row level security;
alter table public.boutique_inquiries enable row level security;
revoke all on public.boutique_catalog, public.boutique_sessions, public.boutique_admin, public.boutique_inquiries from public,anon,authenticated;
grant all on public.boutique_catalog, public.boutique_sessions, public.boutique_admin, public.boutique_inquiries to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
select b,b,b='boutique-designs',8388608,array['image/jpeg','image/png','image/webp'] from unnest(array['boutique-designs','boutique-references']) b;
