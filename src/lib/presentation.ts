import type { AuditItem } from '@/types';

/**
 * Plant presentation check sheet (PCW-H2 2024). Every audit includes these criteria, scored on the same
 * 0 to 1 scale as the safety audit but totalled separately. A copy of the text is stored in each audit.
 */
export const PRESENTATION_CRITERIA: { id: string; text: string }[] = [
  { id: 'pp1', text: 'Buildings and technical installations are in good condition (e.g. no damaged walls, broken doors or windows, corroded structures)' },
  { id: 'pp2', text: 'No old or obsolete buildings and equipment, and no uncleaned areas' },
  { id: 'pp3', text: 'Buildings, equipment and areas are regularly colour-washed according to the state of the art' },
  { id: 'pp4', text: 'Physical surrounding environment is attractive (e.g. landscaping, hoardings)' },
  { id: 'pp5', text: 'Area is fit for work (illumination, ventilation, etc.)' },
];

export function newPresentationItems(): AuditItem[] {
  return PRESENTATION_CRITERIA.map((c, i) => ({ obsId: c.id, no: i + 1, text: c.text, score: null, na: false, remark: '', photos: [] }));
}
