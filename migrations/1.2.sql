-- For an existing 1.1 database, or after schema.sql on a new empty instance.
-- Additive only. Run on a separate preview branch first.
begin;
set local lock_timeout='4s';
alter table members add column if not exists phone text not null default '',
  add column if not exists preferences jsonb not null default '{}',
  add column if not exists portrait uuid;
alter table rooms add column if not exists logo text;
alter table content add column if not exists edited timestamptz,
  add column if not exists request_id uuid,
  add column if not exists quoted int references content(id) on delete set null;
create unique index if not exists unique_send on content(author,request_id);
create unique index if not exists member_tag on members(left(replace(id::text,'-',''),12));
create table if not exists portraits (
  member uuid primary key references members on delete cascade,
  revision uuid unique not null, photo text not null check(length(photo)<=36000)
);
create table if not exists typing (
  member uuid primary key references members on delete cascade,
  room int not null references rooms on delete cascade, until_time timestamptz not null
);
create table if not exists security_events (
  member uuid references members on delete cascade not null,
  event text not null, created timestamptz not null default now()
);
create index if not exists recent_security on security_events(member,created desc);
create table if not exists devices (
  endpoint text primary key, session_token text references sessions(token) on delete cascade not null,
  keys jsonb not null
);
commit;
