# Database review and recovery

## Upgrade from 1.2 to 1.3 Astra

Test migrations/1.3.sql as one transaction on the isolated 1.2 preview database. Check the counts below before and after. Existing photos stay on the original post. Additional photos are tied to it and expire with it. The migration also adds a date marker to devices and an origin-specific private table for Web Push identity when hosting keys are absent. Never export the contents to a client or a public archive.

After approval, confirm a current recovery point before an authorised production upgrade. On a working 1.2 site, apply only 1.3.sql and verify the extra tables and column before merging. For an app rollback restore the previous Netlify build, revert the corresponding merge and leave the additions intact. The previous version will display the first photo only. For database recovery restore into a separate branch and reconcile later changes before any cutover.

## Older upgrade from 1.1 to 1.2

Version 1.2 needs the additive changes in 1.2.sql. The original schema.sql stays unchanged. Never run the base schema on an installed portal.

## Preflight

1. Confirm that you are using a disposable Neon branch. For a clean test, use a schema-only copy with synthetic members or an empty test database with schema.sql followed by 1.2.sql. Do not put real alumni records or production credentials into a pull request environment.
2. Check the database name, role and branch in the Neon console. Record counts privately before the migration. Use the same checks directly afterwards, before generating any test traffic. Allow for concurrent writes and normal content expiry on a live system.

```sql
select current_database(), current_user;
select (select count(*) from members) as members,
       (select count(*) from keys) as passkeys,
       (select count(*) from sessions) as sessions,
       (select count(*) from content) as content,
       (select count(*) from reactions) as reactions;
select count(*) as colliding_tags from
  (select left(replace(id::text,'-',''),12)
     from members group by 1 having count(*)>1) as collisions;
```

If any tags collide or the existing tables differ from schema.sql, stop and review. Do not delete or modify members to work around it.

3. Run all of 1.2.sql as one transaction. It has a short lock timeout. A timeout or failed index creation requires rolling back that transaction and investigating. Schedule an approved live migration at a quiet time because creating indexes can block writers.
4. Verify that the previous app still signs in against the migrated **preview** database. Check the 1.2 preview with two synthetic accounts, then follow the main release checklist.

## What changes

- Members gain optional phone and portrait references and JSON preferences. DOB and login email remain in their existing columns. Announcements default to off. The Members detail view returns phone and full birth date only for fields the member opts to share. These flags use the existing preferences column. The directory list never receives either field. Login addresses and password data stay out of both views.
- A unique index gives each account a short mention identifier. Portraits are fetched separately. Rooms gain an optional logo.
- Content gains nullable edit time, retry identifier and quoted-item reference. Deleting a quoted message clears that reference. Existing thread, room and expiry relationships stay intact. A unique author and request identifier pair deduplicates retried sends while the item exists.
- New tables hold compressed portraits, typing status, recent security events and session-bound Web Push subscriptions. The existing cleanup function remains unchanged. The scheduled application job also clears elapsed typing indicators and security events older than seven days.
- No account provisioning, scheduled migration, backfill, reset or data removal runs during installation. This SQL file is not invoked by the build or production functions.

## Rollback

Before touching production, confirm a usable restore point and retention window. Keep the last working application deploy. If deployment fails after the migration, restore the 1.1 app and leave the extra columns, tables and indexes intact. The old code ignores them and the old cleanup function continues to work. 1.1 will not render new mention labels, quotes, photos on profiles or notification settings. Avoid making edits in 1.1 to content containing mentions.

A code rollback does not reverse SQL. If the database itself needs recovery, stop further writes, restore the pre-change state into a **separate** branch, validate counts, sessions, passkeys and recent changes, then reconcile later writes before a separately approved cutover. Never blindly drop the new structures or overwrite the live branch to roll back an app. The new tables may already contain member data.
