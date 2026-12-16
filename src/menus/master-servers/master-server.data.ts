/**
 * Master Server input data — fields per FSD [LUMINA MES] MOM-0001 - Master Users, Section 7.5.4.2.
 * Used by Master Plants tests as reference data (Section 9.1 DS-MOM0001-06) and for TC-MOM0001-082.
 */
export interface MasterServer {
  /** Mandatory. Unique. Read only after the first save (FR-470, FR-500). */
  name: string;
  /**
   * Mandatory. One plant of Master Plants. Holds the text of the combobox option: the plant
   * NAME is ASSUMED (the {DS-...} token gives the last identity key field, Name). Confirm in the UI.
   */
  plant: string;
  /**
   * Mandatory, one or more business partners. Option text: BP Name ASSUMED. In Section 9.1 several
   * partners would be written comma separated; DS-MOM0001-06 has one.
   */
  businessPartners: string[];
  /** Mandatory. Unique (FR-490). */
  endPoint: string;
  /** Optional. */
  remarks?: string;
}
