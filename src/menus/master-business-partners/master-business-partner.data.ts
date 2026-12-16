/**
 * Master Business Partner input data — fields per FSD [LUMINA MES] MOM-0001 - Master Users,
 * Section 7.5.5.2. Only what Master Plants tests need as reference data (Section 9.1 DS-MOM0001-05).
 */
export interface MasterBusinessPartner {
  /** Mandatory. Unique, case ignored (FR-560). */
  bpNo: string;
  /** Mandatory. Unique, case ignored (FR-560). */
  bpName: string;
  /** Mandatory toggle on the form. undefined = not touched. */
  active?: boolean;
  /** Optional. */
  remarks?: string;
}
