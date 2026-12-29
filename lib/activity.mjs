// Public projections are intentionally distinct from the account owner's response.
export const handle = (id) => id.replaceAll('-', '').slice(0, 12)
export const tagSQL = "left(replace(m.id::text,'-',''),12)"
export const profileFields = 'm.id,m.display,m.bio,m.batch,m.admin,m.portrait'
export const infoSQL = `select hours,(select count(*)::int from members where active and not admin) as total,
(select json_agg(json_build_object('id',id,'name',name,'hasLogo',logo is not null) order by id) from rooms) as rooms from settings`
export function timeline(where, viewer, ascending = false) {
  return `select c.id,c.author,c.created,c.expires,c.body,c.edited,c.image is not null as photo,
case when c.image is null then 0 else 1+(select count(*)::int from album_photos ap where ap.item=c.id) end as "photoCount",
m.display,m.batch,m.admin,m.portrait,
(select count(*)::int from content t where t.room is null and t.parent=c.id and t.expires>now()) as replies,
(select count(*)::int from reactions r where item=c.id and kind='like') as likes,
(select count(*)::int from reactions r where item=c.id and kind='repost') as reposts,
array(select kind from reactions where item=c.id and member=${viewer}) as mine,
case when c.quoted is not null then (select json_build_object('display',a.display,'text',left(q.body,120),'id',q.id,'expires',q.expires)
from content q join members a on a.id=q.author where q.id=c.quoted and q.expires>now() and q.room is not distinct from c.room and q.parent is not distinct from c.parent) end as quote
from content c join members m on c.author=m.id where ${where}
order by c.id ${ascending ? 'asc' : 'desc'} limit 30`
}
export const startSQL = `select s.*,case when not s.temporary then (select row_to_json(i) from (${infoSQL}) i) end as info,
case when not s.temporary and not s.admin and $3 then (select coalesce(json_agg(p),'[]') from (${timeline('c.expires>now() and c.room is null and c.parent is null', 's.id')}) p) end as feed
from (select m.id,m.email,m.display,m.admin,m.temporary,m.portrait,m.bio,m.dob::text,m.batch,m.phone,m.preferences from sessions t join members m on t.member=m.id and t.version=m.version where t.token=$1 and m.admin=$2 and t.expires>now() and m.active and (not temporary or valid_until>now())) s`
// A statement using this projection cannot perform a write for an expired,
// suspended, wrong-role or temporary account. Keep the projection public.
export const sessionViewer = (
  token,
  role,
) => `select m.id,m.display,m.admin,m.batch,m.portrait,m.temporary
from sessions s join members m on m.id=s.member and m.version=s.version
where s.token=${token} and m.admin=${role} and s.expires>now() and m.active
and (not m.temporary or m.valid_until>now())`
export const writeSQL = `with viewer as (${sessionViewer('$1', '$6')}), quota as (
insert into limits(bucket,expires)
select encode(sha256(convert_to('post'||id::text,'UTF8')),'hex'),
now()+interval '60 seconds' from viewer where not temporary
on conflict(bucket) do update set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,
expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits
), uploads as (
insert into limits(bucket,expires,hits)
select encode(sha256(convert_to('images'||id::text,'UTF8')),'hex'),now()+interval '1 hour',1+jsonb_array_length($9::jsonb)
from viewer where not temporary and $3::text is not null
on conflict(bucket) do update set hits=case when limits.expires<=now() then excluded.hits else limits.hits+excluded.hits end,
expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits
), inserted as (
insert into content(author,body,image,room,parent,expires,request_id,quoted)
select viewer.id,$2,$3,$4,$5,least(now()+hours*interval '1 hour',p.expires),$7,$8 from settings
cross join quota cross join viewer left join content p on p.id=$5
where quota.hits<=35 and coalesce((select hits from uploads),0)<=20 and ($5::int is null or (p.room is null and p.parent is null and p.expires>now()))
and ($8::int is null or exists(select 1 from content q where q.id=$8 and q.expires>now()
and q.room is not distinct from $4::int and q.parent is not distinct from $5::int))
on conflict(author,request_id) do nothing returning id,created,expires,body,quoted
), extras as (
insert into album_photos(item,slot,image)
select inserted.id, pic.ordinality, pic.data from inserted
cross join jsonb_array_elements_text($9::jsonb) with ordinality pic(data,ordinality)
)
select row_to_json(viewer) as actor,hits,(select hits from uploads) as uploads, inserted.*, (select json_build_object('id',q.id,'display',m.display,'text',left(q.body,120),'expires',q.expires)
from content q join members m on q.author=m.id where q.id=inserted.quoted) as quote
from viewer left join quota on true left join inserted on true`
export const categories = [
  'posts',
  'groups',
  'mentions',
  'security',
  'birthdays',
  'shareBirthday',
]
export const prefs = (obj) =>
  Object.fromEntries(
    categories.map((k) => [k, obj?.[k] ?? k !== 'shareBirthday']),
  )
export const alertsSQL = `select * from (
select c.id,c.room,coalesce(c.parent,c.id) as root,m.display,c.created,
case when c.body ~* $2 then 'mentions' when c.room is not null then 'groups' when c.parent is not null then 'reply' else 'posts' end as kind,
r.name as detail from content c join members m on m.id=c.author left join rooms r on r.id=c.room
where c.expires>now() and c.author<>$1 and
(case when c.body ~* $2 then $3::boolean when c.room is not null then $4::boolean
else $5::boolean and (c.parent is null or exists(select 1 from content p where p.id=c.parent and p.author=$1)) end)
union all
select null,null,null,'Account',created,'security',event from security_events where member=$1 and $6 and created>now()-interval '7 days'
) events order by created desc limit 40`
export const birthdaysSQL = `select id,display,portrait from members where active and not temporary and id<>$1
and preferences->>'shareBirthday'='true' and to_char(dob,'MMDD')=to_char(now() at time zone 'Asia/Kolkata','MMDD') order by display`
