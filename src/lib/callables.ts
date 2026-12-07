import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import type { Role } from '@/types';

/** Safety officers: email + password. Everyone else: employee number + PIN. */
export type CreateUserInput = { name: string; roles: Role[]; test?: boolean } & (
  | { email: string; password: string }
  | { empNo: string; pin: string }
);

export interface UpdateUserInput {
  uid: string;
  name?: string;
  roles?: Role[];
  active?: boolean;
  test?: boolean;
}

const call =
  <I, O = { ok: true }>(name: string) =>
  async (data: I): Promise<O> =>
    (await httpsCallable<I, O>(functions, name)(data)).data;

export const createUser = call<CreateUserInput, { ok: true; uid: string }>('createUser');
export const updateUser = call<UpdateUserInput>('updateUser');
/** New PIN for staff accounts, new password for safety officer accounts. */
export const resetCredential = call<{ uid: string; secret: string }>('resetCredential');
/** Creates a safety officer account with the setup code. Usable any number of times. */
export const registerSafetyOfficer = call<{ name: string; email: string; password: string; setupCode: string; test: boolean }>('registerSafetyOfficer');

/** Emails an audit's results to the given addresses, sent from the plant's mailbox. */
export const sendAuditEmail = call<{ auditId: string; to: string[]; note?: string }, { ok: true; sent: number }>('sendAuditEmail');
/** Sends a short test message so the safety officer can confirm the mailbox settings work. */
export const sendTestEmail = call<{ to: string }>('sendTestEmail');

/** Turns Firebase callable errors into a message a user can act on. */
export function callableMessage(err: unknown): string {
  const e = err as { code?: string; message?: string };
  if (!navigator.onLine) return 'You are offline. Connect to the internet and try again.';
  if (e?.code === 'functions/unavailable') return 'The server could not be reached. Try again in a moment.';
  return e?.message?.replace(/^.*?:\s*/, '') || 'Something went wrong. Try again.';
}
