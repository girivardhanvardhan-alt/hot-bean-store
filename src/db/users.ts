import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string
) {
  try {
    const cleanEmail = (email || `${uid}@member.groundwork.local`).slice(0, 160);
    const cleanName = (displayName || cleanEmail.split('@')[0] || 'Guest').slice(0, 80);

    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        displayName: cleanName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          displayName: cleanName,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to sync user profile right now.', { cause: error });
  }
}
