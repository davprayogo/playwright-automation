/**
 * Master Plant input data — fields per FSD [LUMINA MES] MOM-0001 - Master Plants, Section 7.5.2.
 * Active is not on the form (confirmed by QA, 16 Dec 2026): a new plant is active, and Active
 * changes only through the general Lumina active/inactive process (BasePage.deactivate*).
 */
export interface MasterPlant {
  /** Mandatory. Unique, case ignored (FR-30). No maximum length in the FSD. */
  code: string;
  /** Mandatory. Unique, case ignored (FR-40). No maximum length in the FSD. */
  name: string;
  /** Optional, free text. Label "Remark" on the form and the detail view (confirmed 16 Dec 2026). */
  remark?: string;
}

/**
 * One row of the Master Plants import file (FR-90): the template has three columns,
 * Plant Code, Plant Name and Remark. No Active column.
 */
export interface PlantImportRow {
  /** Plant Code column. Match key: a new code adds a plant, an existing one updates it (FR-110). */
  code: string;
  /** Plant Name column. "" = left empty in the file. */
  name: string;
  /** Remark column. undefined or "" = empty cell. */
  remark?: string;
}