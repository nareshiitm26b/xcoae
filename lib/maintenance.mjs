// Leave the original 1.1 cleanup routine intact for application rollbacks.
export async function maintain(db) {
  await db.query('select cleanup()')
  await db.query(
    "delete from security_events where created<now()-interval '7 days'",
  )
  await db.query('delete from typing where until_time<now()')
}
