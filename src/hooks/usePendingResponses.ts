import { useLiveQuery } from 'dexie-react-hooks';
import { localDb } from '@/lib/localdb';

/** Action ids with a response waiting in this device's outbox. */
export function usePendingResponses(uid: string | null): Set<string> {
  const ids = useLiveQuery(
    async () =>
      uid
        ? (await localDb.outbox.where('uid').equals(uid).toArray()).flatMap((o) => (o.kind === 'action-response' ? [o.payload.actionId] : []))
        : [],
    [uid],
    [] as string[],
  );
  return new Set(ids);
}
