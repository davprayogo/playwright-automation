/** Digi Tag Master input data — fields per FSD MOM-189 Section 7.5 (Detail View / Input Parameters). */

/**
 * Options of Equipment Digi Tag Template. Not a menu: a fixed list with one option
 * (confirmed by QA, 04 Dec 2026). FSD MOM-189 FR-70 / Section 8.1 describe a template table
 * with Active: recorded as a finding for the FSD owner.
 */
export const DIGI_TAG_TEMPLATES = ["Equipment Template"] as const;

export interface DigiTagMaster {
  /** Mandatory, max 50 chars. Saved trimmed. Unique across all digi tags, ignoring case. */
  shelfId: string;
  /** Mandatory, max 100 chars. Saved trimmed. Not unique. */
  name: string;
  /** Mandatory. Combobox of active areas; each option shows the area name only (confirmed by QA, 04 Dec 2026). */
  area: string;
  /** Mandatory. One value of DIGI_TAG_TEMPLATES. */
  template: string;
  /** Optional, max 255 chars. */
  description?: string;
  /** Optional, max 255 chars. */
  remark?: string;
}