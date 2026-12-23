begin;
create table members(
 id uuid primary key default gen_random_uuid(), email text unique not null, legal_name text not null,
 dob date, display text not null, batch text not null default '', bio text not null default '',
 admin boolean not null default false, active boolean not null default true, pw text not null,
 setup text, temporary boolean not null default true, valid_until timestamptz default now()+interval '7 days',
 version integer not null default 1, joined timestamptz not null default now()
);
create table sessions(
 token text primary key, member uuid references members on delete cascade not null, version int not null,
 expires timestamptz not null default now()+interval '7 days', fresh timestamptz not null default now()
);
create table challenges(
 id text primary key, kind text not null, challenge text not null, member uuid references members on delete cascade,
 expires timestamptz not null default now()+interval '3 minutes'
);
create table keys(
 id text primary key, member uuid not null references members on delete cascade,
 pub text not null, counter bigint not null, added timestamptz default now()
);
create table limits(bucket text primary key, hits integer not null default 1, expires timestamptz not null);
create table settings(id boolean primary key check(id), hours int not null check(hours between 28 and 168));
insert into settings values(true,48);
create table rooms(id int generated always as identity primary key, name text unique not null);
insert into rooms(name) values ('Atti'),('Opportunities'),('Reunions');
create table content(
 id int generated always as identity primary key, author uuid not null references members on delete cascade,
 body text not null check(length(body)<=2000), image text check(length(image)<=480000),
 parent int references content on delete cascade, room int references rooms on delete cascade,
 created timestamptz not null default now(), expires timestamptz not null,
 check (parent is null or room is null), check(body<>'' or image is not null)
);
create index timeline on content(room,parent,id desc);
create index expirations on content(expires);
create index byauthor on content(author);
create table reactions(
 item int references content on delete cascade, member uuid references members on delete cascade,
 kind text check(kind in ('like','bookmark','repost')), created timestamptz default now(),
 primary key(item,member,kind)
);
create function cleanup() returns void language plpgsql as $$
begin
 delete from content where expires<=now();
 delete from limits where expires<=now();
 delete from sessions where expires<=now();
 delete from challenges where expires<=now();
end $$;
commit;
