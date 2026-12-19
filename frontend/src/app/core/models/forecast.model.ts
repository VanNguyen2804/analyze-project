import { LotteryCategory } from './lottery-category.model';

export type SettlementStatus = 'PENDING' | 'SETTLED' | 'RESULT_UNAVAILABLE';
export interface ForecastSettlement {
  status: SettlementStatus;
  actualNumbers: number[] | null;
  matched: number | null;
  frequencyMatched?: number | null;
  randomMatched?: number | null;
}
export interface ForecastTicket {
  id: string;
  targetDate: string;
  createdAt: string;
  numbers: number[];
  settlement?: ForecastSettlement | null;
}
export interface SavedForecast extends ForecastTicket {
  algorithm: string;
  modelVersion: string;
}
export interface ForecastGroup {
  cohort: string;
  algorithm: string;
  modelVersion: string;
  configurationHash: string;
  evaluatedDraws: number;
  savedForecasts: number;
  pendingOrUnavailable: number;
  matchHistogram: number[];
  averageMatched: number | null;
  frequencyAverageMatched: number | null;
  randomAverageMatched: number | null;
  hit3RatePercent: number | null;
  hit4RatePercent?: number | null;
  hit5RatePercent?: number | null;
  hit4Count?: number;
  hit4Interval95?: number[] | null;
  firstTargetDate?: string;
  lastTargetDate?: string;
  budget?: number;
  evidenceType?: string;
}
export interface ForecastOverview {
  evaluationWindow?: { fromDate: string | null; toDate: string | null };
  enabled: boolean;
  asOf?: string;
  rows: SavedForecast[];
  totalRows: number;
  evaluation: { groups: ForecastGroup[]; excludedInvalidSnapshots?: number };
}
export interface LabOutcome {
  category: LotteryCategory;
  model?: string;
  status: string;
  message?: string;
}
export interface LabRun {
  status: string;
  checkedAt?: string;
  message?: string;
  outcomes?: LabOutcome[];
}
export interface LabHistoricalHits {
  cohort: string;
  cohortTag: string;
  modelVersion: string;
  bestMatched: number;
  hitTickets: number;
  hitDraws: number;
  latestHitDate: string;
}
export interface LabTicket extends ForecastTicket {
  replacementSuggestion?: {
    remove: number;
    add: number;
    removeRank: number;
    addRank: number;
    scoreType: string;
    trainingThrough: string;
  } | null;
  selectionEvidence?: HistoricalSelectionEvidence | null;
  experimentPolicy?: { topK: number; focusedTickets: number; overlapPenalty: number } | null;
  cohort?: string;
  modelVersion?: string;
  pastPerformance?: {
    cohorts?: LabHistoricalHits[];
    bestMatched: number;
    hitTickets: number;
    hitDraws: number;
    latestHitDate: string;
  };
  model: string;
  feedback?: { draws: number; tickets: number; ticketMatchHistogram: number[] } | null;
}
export interface HistoricalNumberEvidence {
  number: number;
  rank: number;
  historicalCount: number;
  trainingDraws: number;
  recentCount: number;
  recentDraws: number;
  gapDraws: number;
  decayedFrequency: number;
  modelScore: number;
  contributions: Record<string, number>;
}
export interface HistoricalSelectionEvidence {
  version: string;
  trainingFrom: string;
  trainingThrough: string;
  trainingDraws: number;
  candidateNumbers: number;
  selectionScore: number;
  numberScore: number;
  pairScore: number;
  overlapCost: number;
  numbers: HistoricalNumberEvidence[];
  strongestPairs: {
    numbers: number[];
    historicalCount: number;
    trainingDraws: number;
    smoothedLift: number;
  }[];
}
export interface LabProgressLevel {
  threshold: number;
  ticketHits: number;
  ticketPercent: number | null;
  drawHits: number;
  drawPercent: number | null;
  frequencyTicketPercent: number | null;
  randomTicketPercent: number | null;
}
export interface LabPredictionPerformance {
  evaluatedDraws: number;
  evaluatedTickets: number;
  hitTickets: number;
  bestMatched: number;
  latestHitDate: string | null;
  levels: { threshold: number; drawHits: number; drawPercent: number | null }[];
}
export interface LabTicketPriority {
  ticketId: string;
  slot: number;
  rank: number;
  performance: LabPredictionPerformance;
  timeline: {
    targetDate: string;
    numbers: number[];
    actualNumbers: number[];
    matched: number;
    modelVersion: string;
  }[];
}
export interface LabPredictionGroup {
  ticketPriorities?: LabTicketPriority[];
  model: string;
  modelVersion: string;
  cohort: string;
  targetDate: string;
  tickets: LabTicket[];
  performance: LabPredictionPerformance;
  history: (LabPredictionPerformance & { cohort: string; modelVersion: string })[];
}
export interface LabPredictions {
  hasMore?: boolean;
  category: LotteryCategory;
  targetDate: string;
  asOf: string;
  groups: LabPredictionGroup[];
  assemblyExperiment?: AssemblyExperiment;
}
export interface AssemblyLevel {
  threshold: number;
  opportunityDraws: number;
  hitDraws: number;
  missedDraws: number;
  drawPercent: number | null;
  conversionPercent: number | null;
  drawInterval95: number[];
  conversionInterval95: number[];
}
export interface AssemblySummary {
  evaluatedDraws: number;
  evaluatedTickets: number;
  levels: AssemblyLevel[];
  averageUniqueNumbers: number | null;
  minimumUniqueNumbers: number;
  maximumUniqueNumbers: number;
  averageUnionHits: number | null;
  averageBestTicketHits: number | null;
  averageAssemblyGap: number | null;
  unionHistogram: number[];
  bestTicketHistogram: number[];
}
export interface AssemblyDraw {
  selectionEvidence?: (HistoricalSelectionEvidence | null)[];
  targetDate: string;
  actualNumbers: number[];
  tickets: number[][];
  ticketMatches: number[];
  unionHits: number;
  bestTicketHits: number;
  assemblyGap: number;
  uniqueNumberCount: number;
  topKHits: Record<string, number>;
}
export interface AssemblyCohort {
  cohort: string;
  cohortTag?: string;
  model: string;
  modelVersion: string;
  summary: AssemblySummary;
  timeline: AssemblyDraw[];
}
export interface AssemblyComparison {
  key: string;
  leftModel: string;
  rightModel: string;
  leftCohort: string;
  rightCohort: string;
  leftTag?: string;
  rightTag?: string;
  pairedDraws: number;
  left: AssemblySummary;
  right: AssemblySummary;
  targetDates: string[];
  leftBetterDraws: number;
  rightBetterDraws: number;
}
export interface AssemblyExperiment {
  version: string;
  category: LotteryCategory;
  budget: number;
  evidenceType: string;
  automaticPromotion: boolean;
  excludedBatches: Record<string, number>;
  cohorts: AssemblyCohort[];
  comparisons: AssemblyComparison[];
}
export interface LabProgress {
  evaluationVersion: string;
  evaluatedTickets: number;
  totalMatched: number;
  bestTicketMatched: number;
  averageMatchedPerTicket: number | null;
  frequencyAverageMatched: number | null;
  randomAverageMatched: number | null;
  recent30AverageMatched: number | null;
  previous30AverageMatched: number | null;
  matchHistogram: number[];
  levels: LabProgressLevel[];
  timeline: {
    targetDate: string;
    matched: number;
    cumulativeMatched: number;
    averageMatchedPerTicket: number;
  }[];
}
export interface LabGroup {
  experimental?: boolean;
  assembly?: {
    targetDate: string;
    unionHits: number;
    bestTicketHits: number;
    assemblyGap: number;
    uniqueNumberCount: number;
    conditionalHit4: boolean | null;
    conditionalHit5: boolean | null;
    topKHits: Record<string, number>;
  }[];
  cohortTag?: string;
  feedbackComparison?: {
    pairedDraws: number;
    averageMatched: number | null;
    noFeedbackAverageMatched: number | null;
    difference: number | null;
  } | null;
  probability?: {
    evaluatedDraws: number;
    observations: number;
    brierScore: number | null;
    logLoss: number | null;
    uniformBrierScore: number | null;
    uniformLogLoss: number | null;
    bins: {
      lower: number;
      upper: number;
      count: number;
      predicted: number | null;
      observed: number | null;
    }[];
  };
  feedbackEnabled?: boolean;
  progress?: LabProgress;
  cohort: string;
  model: string;
  modelVersion: string;
  evaluatedDraws: number;
  savedDraws: number;
  ticketHit3Percent: number | null;
  drawHit3Percent: number | null;
  frequencyHit3Percent: number | null;
  randomHit3Percent: number | null;
  recent30Percent: number | null;
  previous30Percent: number | null;
  continuous60: boolean;
  status: 'VALIDATION_CANDIDATE' | 'COLLECTING';
}
export interface LabOverview {
  hasMore?: boolean;
  highlights?: LabTicket[];
  enabled: boolean;
  lastRun: LabRun;
  budget: number;
  page: number;
  totalRows: number;
  rows: LabTicket[];
  groups: LabGroup[];
}
export interface ForecastMutationResult {
  status?: string;
  message?: string;
}
