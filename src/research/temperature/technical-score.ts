export type TechnicalScoreFactorId = "weekReturn" | "monthReturn" | "relativeWeek" | "ma20Position" | "volumeParticipation";

export interface TechnicalScoreFactorDefinition {
  id: TechnicalScoreFactorId;
  label: string;
  nominalWeight: number;
  formula: string;
  inputs: { key: string; label: string; suffix?: string }[];
}

export interface TechnicalScoreFactorBreakdown {
  id: TechnicalScoreFactorId;
  rawInputs: Record<string, number | null>;
  normalizedScore: number | null;
  /** Original five-factor weight, before dropping missing inputs. */
  nominalWeight: number;
  /** Nominal weight / availableWeight; missing factors have zero effective weight. */
  effectiveWeight: number;
  /** Contribution to the unrounded final score; null means this factor is missing. */
  weightedContribution: number | null;
}

export interface TechnicalScoreBreakdown {
  score: number | null;
  /** Fraction of nominal model weight covered by the available inputs, not confidence or probability. */
  availableWeight: number;
  factors: TechnicalScoreFactorBreakdown[];
  missingFactorIds: TechnicalScoreFactorId[];
}
