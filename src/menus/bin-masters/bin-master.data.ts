/** Bin Master input data — fields per FSD MOM-96 Section 7.5.2 (Header fields). */

/** Fixed list of Bin Type (FSD MOM-96 FR-70), in the FSD order. */
export const BIN_TYPES = ["Raw Material", "Equipment", "Asset", "Sparepart"] as const;
export type BinType = (typeof BIN_TYPES)[number];

export interface BinMaster {
  /**
   * Mandatory. Combobox of active racks. Each option shows
   * "{Storage Location Name} - {Rack Name}" (confirmed by QA, 04 Dec 2026).
   * Give the full option text, or the rack name only when that name is unique among the options.
   */
  rack: string;
  /** Mandatory. One value of BIN_TYPES (select only). */
  binType: BinType | string;
  /**
   * Optional. Combobox of active digi tags. Each option shows "{Shelf ID} - {Digi Tag Name}"
   * (confirmed by QA, 04 Dec 2026). Shelf ID is unique. Give the full option text, or the Shelf ID only.
   */
  digiTag?: string;
  /** Mandatory, max 100 chars. Saved trimmed. Unique across all bins, ignoring case. */
  name: string;
  /** Optional, max 100 chars. Free text. */
  equipmentType?: string;
  /** Optional, max 100 chars. Free text. */
  materialStorageClass?: string;
  /** Yes/No, No for a new bin. */
  highValue?: boolean;
  /** Yes/No, No for a new bin. */
  highVolume?: boolean;
  /** Optional, max 255 chars. */
  description?: string;
  /** Optional, max 255 chars. */
  remark?: string;
}