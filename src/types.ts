export type Role = 'admin' | 'auditor';
export type Portal = 'admin' | 'audit';

export const PORTALS: Record<Portal, { role: Role; title: string; path: string }> = {
  audit: { role: 'auditor', title: 'Auditor', path: '/audit' },
  admin: { role: 'admin', title: 'Safety officer', path: '/admin' },
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Safety officer',
  auditor: 'Auditor',
};

/**
 * Directory entry kept in config/main so names resolve without extra reads.
 * Auditors sign in with empNo + PIN; safety officers with email.
 */
export interface Person {
  uid: string;
  empNo: string;
  email?: string;
  name: string;
  roles: Role[];
  active: boolean;
  /** Test account: badge in the Users list so it can be switched off before go-live. */
  test?: boolean;
}

export interface Area {
  id: string;
  name: string;
  order: number;
  /** Hidden areas (and their sub-areas) disappear from pickers; past audits keep them. */
  active?: boolean;
}

export interface ContractorLink {
  contractorId: string;
  scope: string;
}

export interface SubArea {
  id: string;
  areaId: string;
  name: string;
  order: number;
  /** Area owner and manager are names only: they do not sign in. */
  ownerName: string;
  managerName: string;
  /** Email addresses (comma separated) that get the audit result by email. Optional. */
  ownerEmail?: string;
  managerEmail?: string;
  contractors: ContractorLink[];
  active: boolean;
}

export interface Contractor {
  id: string;
  name: string;
  active: boolean;
}

export interface Bands {
  /** Lowest % shown green. */
  green: number;
  /** Lowest % shown amber. Anything lower is red. */
  amber: number;
}

export interface ConfigMain {
  areas: Area[];
  subAreas: SubArea[];
  contractors: Contractor[];
  people: Person[];
  bands: Bands;
}

export interface Observation {
  id: string;
  text: string;
  order: number;
  active: boolean;
}

export interface ConfigChecklists {
  /** subAreaId -> observation list */
  lists: Record<string, Observation[]>;
}

export type ScoreValue = 0 | 0.25 | 0.5 | 0.75 | 1;

export const MAX_PHOTOS_PER_ITEM = 5;

/** One observation inside an audit, with a copy of the text it was scored against. */
export interface AuditItem {
  obsId: string;
  no: number;
  text: string;
  score: ScoreValue | null;
  na: boolean;
  remark: string;
  /** Storage paths of full-size photos. The thumbnail is the same path with a `_t` suffix. */
  photos: string[];
}

/** An audit in progress, kept only on the device. */
export interface AuditDraft {
  id: string;
  uid: string;
  subAreaId: string;
  startedAt: number;
  updatedAt: number;
  items: AuditItem[];
  /** Plant presentation check. Must be complete before submit; drafts older than this feature get it on open. */
  presentation?: AuditItem[];
  /** Entered by the auditor for this audit. Starts from the sub-area's saved people. */
  ownerNames?: string[];
  managerName?: string;
}

export const MAX_OWNERS = 3;

/** The two parts of every audit. Each is scored on its own. */
export type AuditPart = 'audit' | 'presentation';
export const PART_LABEL: Record<AuditPart, string> = { audit: 'Safety audit', presentation: 'Plant presentation' };

export interface AuditTotals {
  scoredSum: number;
  applicable: number;
  naCount: number;
  belowOneCount: number;
  photoCount: number;
  pct: number | null;
}

/** The plant presentation check inside an audit, with its own totals. */
export interface PresentationResult extends AuditTotals {
  items: AuditItem[];
}

/** audits/{id}: written once by the auditor's device. */
export interface AuditDoc extends AuditTotals {
  id: string;
  month: string;
  date: string;
  areaId: string;
  areaName: string;
  subAreaId: string;
  subAreaName: string;
  auditorUid: string;
  auditorName: string;
  auditorEmpNo: string;
  ownerName: string;
  managerName: string;
  contractors: { name: string; scope: string }[];
  items: AuditItem[];
  /** Plant presentation check, scored separately. Absent on audits submitted before it existed. */
  presentation?: PresentationResult;
  startedAt: number;
  clientSubmittedAt: number;
  submittedAt?: unknown;
  appVersion: string;
  voided?: boolean;
  voidReason?: string;
}

export type ActionStatus = 'open' | 'closed' | 'void';

/** actions/{auditId}_{obsId}: one per observation scored below 1. */
export interface ActionDoc {
  id: string;
  auditId: string;
  month: string;
  areaId: string;
  areaName: string;
  subAreaId: string;
  subAreaName: string;
  obsId: string;
  obsNo: number;
  obsText: string;
  score: ScoreValue;
  remark: string;
  photos: string[];
  raisedBy: string;
  raisedByName: string;
  raisedAt?: unknown;
  /** Copied from the sub-area when raised. */
  ownerName: string;
  managerName: string;
  status: ActionStatus;
  /** Recorded by the safety officer when closing. `fixedBy` is who did the work. */
  response?: { comment: string; fixedBy: string; photos: string[]; byUid: string; byName: string; at: unknown };
  closedAt?: unknown;
}

/** notifications/{id}: written by Cloud Functions, read and marked read by its owner. */
export interface AppNotification {
  id: string;
  uid: string;
  kind: 'audit' | 'action' | 'info';
  title: string;
  body: string;
  /** In-app path to open, e.g. /admin/audits/abc. */
  link: string;
  read: boolean;
  createdAt?: { toMillis: () => number } | null;
}
