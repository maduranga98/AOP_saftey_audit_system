import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where, writeBatch, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AppNotification } from '@/types';

/** The signed-in user's latest 30 notifications, live. Marking read only changes the `read` flag. */
export function useNotifications(uid: string | null) {
  const [items, setItems] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db, 'notifications'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setItems(snap.docs.map((d) => ({ ...(d.data() as AppNotification), id: d.id }))),
      () => setItems([]),
    );
  }, [uid]);

  const unread = items.filter((n) => !n.read).length;
  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    const batch = writeBatch(db);
    ids.forEach((id) => batch.update(doc(db, 'notifications', id), { read: true }));
    await batch.commit().catch(() => undefined);
  };
  return { items, unread, markRead };
}
