import { like, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { appMeta } from '../db/schema';

/**
 * What REMATCH keeps in app_meta about sessions and the health store. Apart from healthService,
 * so that erasing works without the native module.
 */
export const SAVED_PREFIX = 'health.saved.';
export const HEART_PREFIX = 'health.hr.';
/** Results that are gone here while the health store still has their workout. */
export const REMOVAL_PREFIX = 'health.delete.';

/**
 * Forgets every heart rate and every energy. Which sessions were exported stays known: a backup
 * restored later would otherwise put all of them into the health store a second time.
 */
export async function forgetHealthValues(): Promise<void> {
  const db = getDb();
  await db.delete(appMeta).where(like(appMeta.key, `${HEART_PREFIX}%`));
  // Records from before the energy was kept are bare ids, not JSON. Those stay as they are.
  await db
    .update(appMeta)
    .set({ value: sql`case when json_valid(${appMeta.value}) then json_set(${appMeta.value}, '$.kcal', null) else ${appMeta.value} end` })
    .where(sql`${appMeta.key} like ${`${SAVED_PREFIX}%`} and ${appMeta.value} like '{%'`);
}
