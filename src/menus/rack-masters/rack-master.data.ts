/** Rack Master input data — fields per FSD MOM-95 Section 7.5.2 (Header fields). */
export interface RackMaster {
  /**
   * Mandatory. Combobox of active storage locations. Each option shows
   * "{Storage Location Name} - {Area Name}" (confirmed by QA, 02 Dec 2026).
   * Give the full option text, or the storage location name only when that name is
   * unique among the options.
   */
  storageLocation: string;
  /** Mandatory, max 100 chars. Saved trimmed. Unique within the storage location, ignoring case. */
  name: string;
  /** Optional, max 255 chars. */
  description?: string;
  /** Optional, max 255 chars. */
  remark?: string;
}
