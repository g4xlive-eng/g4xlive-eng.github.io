export type EventCategory = 'derivatives' | 'institutional' | 'macro' | 'corporate' | 'custom';
export type EventCertainty = 'official' | 'calculated' | 'inferred' | 'user';
export type EventPhase = 'before' | 'during' | 'after' | 'inactive';
export type EventImpact = 'high' | 'medium' | 'low';
export interface EventSource { name: string; url: string; verifiedAt: string }
export interface EventStage {
  start: string;
  end: string;
  title: string;
  description: string;
  checks: string[];
}
export interface CalendarEvent {
  id: string;
  title: string;
  subtitle?: string;
  date: string;
  /** Wall-clock time in America/New_York. Omitted means an all-day date. */
  time?: string;
  category: EventCategory;
  impact: EventImpact;
  /** Editorial importance, independent from urgency and market direction. */
  importance?: 1 | 2 | 3 | 4 | 5;
  certainty: EventCertainty;
  source: EventSource;
  description: string;
  stages: { before: EventStage; during: EventStage; after: EventStage };
  symbols: string[];
  ruleId?: string;
  indexChange?: {
    changeId: string;
    index: 'sp500' | 'nasdaq100';
    indexName: string;
    node: 'announcement' | 'effective';
    announcementDate: string;
    effectiveDate: string;
    effectiveSession: 'before-open' | 'after-close' | 'unknown';
    additions: {ticker:string;name:string}[];
    deletions: {ticker:string;name:string}[];
    reason: string;
    notes: string[];
  };
  corporate?: {
    kind: 'earnings' | 'call' | 'activity' | 'revenue';
    scope: 'market' | 'sector' | 'company';
    marketStars: 1 | 2 | 3 | 4 | 5;
    sectorStars: 1 | 2 | 3 | 4 | 5;
    readThrough: string;
    limits: string;
    period?: string;
    session?: 'before-open' | 'after-close' | 'during' | 'all-day' | 'unknown' | 'morning';
    groupId: string;
  };
}
export interface MarketSession {
  isTradingDay: boolean;
  holiday?: string;
  closeTime: '16:00' | '13:00';
  earlyClose: boolean;
}
