export type Direction = 'up' | 'down' | 'flat';
export type Stage = '冰冻' | '融冰' | '升温' | '趋势' | '过热' | '降温';
export type RiskGate = 'red' | 'yellow' | 'green';
export type Confidence = '高' | '中' | '低';
export interface PricePoint { date: string; close: number; volume: number | null }
export interface TemperatureHistory {
  points: {date:string;score:number|null;coverage?:number;availableWeight?:number;memberCount?:number;breadth?:number|null}[];
  scoringVersion: string; generatedAt:string; source:string; note:string;
  method:'recomputed'|'archived'; ticker?:string; benchmark?:string;
}
export interface ResearchDimension {
  state:string; confidence:Confidence; evidence:string[]; source:string[]; asOf:string;
  methodology:'事实'|'系统分析'|'代理推断'|'数据缺失';
  verifiedAt?:string; validUntil?:string; expired?:boolean;
}
export type ResearchDimensions = Record<'fundamentals'|'expectations'|'crowding'|'relativeStrength'|'eventResponse'|'priceReward',ResearchDimension>;
export interface LevelZone {low:number;high:number;strength:string;touches:number;lastTest:string;distancePct:number;reasons:string[];confirmation:string;invalidation:string}
export interface PriceLevelAnalysis {
  version:string; ticker:string; asOf:string; generatedAt:string; source:string;
  status:'ready'|'partial'|'unavailable'; basis:'regular-close'; referencePrice:number|null;
  historyStart:string|null;historyEnd:string|null;historyCount:number;
  strength:{label:string;relativeMarket5:number|null;relativeSector5:number|null;relativeMarket20:number|null;relativeSector20:number|null;sectorBenchmark:string|null;reason:string};
  trend:string; support:LevelZone[];resistance:LevelZone[];notes:string[];confidence:string;
}
export interface CloudTemperatureStock {
  ticker:string;name:string;sectorId:string;sectorName:string;assetType:string;scanScope:'active'|'manual'|'reference';
  asOf:string;price:number;dayReturn:number|null;weekReturn:number|null;monthReturn:number|null;
  relativeWeek:number|null;volumeRatio:number|null;above20DayAverage:boolean|null;
  temperature:number|null;previousTemperature:number|null;previousWeekReturn?:number|null;
  direction:Direction;stage:Stage;stageNote?:string;confidence:Confidence;reasons:string[];
  riskGate:RiskGate;riskVerification?:'verified'|'pending';riskReasons?:string[];
  holding?:boolean;favorite?:boolean;priority?:number;
  catalyst?:{date:string;title:string;scope:string;sourceLabel:string;sourceUrl:string};
  analysis:ResearchDimensions;history?:TemperatureHistory;historyNotice?:string;
  scoreBreakdown?:import('./technical-score').TechnicalScoreBreakdown;
  priceLevels?:PriceLevelAnalysis;
  priceLevelEvidence?:{points:{date:string;close:number;session?:string;isComplete?:boolean}[];source:string;fetchedAt:string;notes:string[]};
}
export interface CloudTemperatureSector {
  id:string;name:string;benchmark:string;benchmarkName:string;asOf:string;price:number;
  weekReturn:number|null;monthReturn:number|null;relativeWeek:number|null;breadth:number|null;volumeRatio:number|null;
  score:number|null;previousScore:number|null;benchmarkScore?:number|null;previousBenchmarkScore?:number|null;
  direction:Direction;stage:Stage;confidence:Confidence;summary:string;memberCount:number;
  breadthTickers?:string[];source:string;history?:TemperatureHistory;historyNotice?:string;
}
export interface CloudTemperatureSnapshot {
  scoringVersion?:string;isIntraday?:boolean;generatedAt:string;analysisAsOf:string;inventoryTotal:number;removedCount:number;
  provider:string;policy:'COMPLETED_REGULAR_SESSION_ONLY';
  environment:{asOf:string;score:number|null;previousScore:number|null;direction:Direction;stage:Stage;confidence:Confidence;summary:string;benchmarks:{ticker:string;name:string;weekReturn:number|null;monthReturn:number|null}[];history?:TemperatureHistory;historyNotice?:string};
  stocks:CloudTemperatureStock[];sectors:CloudTemperatureSector[];
  failures:{ticker:string;reason:string}[];qualityWarnings?:string[];
  syncSummary?:{successful:number;failed:number;total:number;attemptedAt:string};
  cloudPublication?:{publishedAt:string;source:string;sourceSha256:string;notice:string};
}
