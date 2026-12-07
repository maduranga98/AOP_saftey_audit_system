import { createHash } from 'node:crypto';
import { FieldValue, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { db, type Person } from './shared';

export interface Notice {
  kind: 'audit' | 'action' | 'info';
  title: string;
  body: string;
  /** In-app path opened when the notification is tapped. */
  link: string;
}

export const tokenId = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Active safety officers from the people directory. */
export async function activeAdmins(): Promise<Person[]> {
  const people = ((await db.doc('config/main').get()).get('people') as Person[] | undefined) ?? [];
  return people.filter((p) => p.active && p.roles.includes('admin'));
}

/** Saves an in-app notification for each user and pushes it to their registered phones. Never throws. */
export async function notifyUsers(uids: string[], notice: Notice): Promise<void> {
  const targets = [...new Set(uids)].filter(Boolean);
  if (!targets.length) return;
  try {
    const batch = db.batch();
    for (const uid of targets) {
      batch.set(db.collection('notifications').doc(), { uid, ...notice, read: false, createdAt: FieldValue.serverTimestamp() });
    }
    await batch.commit();

    const devices: QueryDocumentSnapshot[] = [];
    for (let i = 0; i < targets.length; i += 30) {
      devices.push(...(await db.collection('devices').where('uid', 'in', targets.slice(i, i + 30)).get()).docs);
    }
    if (!devices.length) return;
    const res = await getMessaging().sendEachForMulticast({
      tokens: devices.map((d) => d.get('token') as string),
      data: { title: notice.title, body: notice.body, link: notice.link },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });
    // Drop tokens the browser no longer accepts (app uninstalled, permission removed).
    const dead = res.responses
      .map((r, i) => ({ r, ref: devices[i].ref }))
      .filter(({ r }) => !r.success && /registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.error?.code ?? ''));
    await Promise.all(dead.map(({ ref }) => ref.delete()));
  } catch (err) {
    console.error('notifyUsers failed', err);
  }
}
