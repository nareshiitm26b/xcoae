-- Apply after 1.2. Existing content.image is the first photo.
begin;
set local lock_timeout='4s';
create table if not exists album_photos (
  item int references content on delete cascade not null,
  slot smallint not null check(slot between 1 and 7),
  image text not null check(length(image)<=480000),
  primary key(item,slot)
);
alter table devices add column if not exists birthday_sent date;
-- A dedicated origin key is generated only if the host supplies no VAPID keys.
create table if not exists push_identity (
  origin text primary key, public_key text not null, private_key text not null
);
revoke all on push_identity from public;
commit;
