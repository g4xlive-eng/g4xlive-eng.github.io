/** Read-only projection of immutable local analysis archives. Per-stock dates must remain intact. */
export interface ReviewStock { ticker:string; asOf:string; price:number|null; temperature:number|null }
export interface ReviewSnapshot {
  analysisAsOf:string; generatedAt:string; scoringVersion?:string; provider:string;
  policy:'COMPLETED_REGULAR_SESSION_ONLY'; isIntraday?:boolean; stocks:ReviewStock[]; sectors?:unknown[];
}
export interface ArchivedAnalysis {
  archiveVersion:1; scoringVersion:string; snapshot:ReviewSnapshot;
  archiveId?:string; sourceDigest?:string;
}
export interface ReviewArchiveBundle {
  schemaVersion:1; exportedAt:string; sourceArchiveCount:number; dates:string[]; archives:ArchivedAnalysis[];
}
export interface ReviewMarketSnapshot {
  analysisAsOf:string; generatedAt:string; provider:string; scoringVersion?:string;
  stocks:{ticker:string;name?:string;asOf?:string;temperature?:number|null;price?:number|null;assetType?:string}[];
}
