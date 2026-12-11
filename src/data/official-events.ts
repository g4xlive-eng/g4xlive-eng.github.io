import type { EventSource } from '../types';

export const VERIFIED_AT = '2026-11-01';
export const SOURCES: Record<string, EventSource> = {
  nyse: { name: 'NYSE · Holidays & Trading Hours', url: 'https://www.nyse.com/trade/hours-calendars', verifiedAt: VERIFIED_AT },
  cboe: { name: 'Cboe · 2026 Options Expiration Calendar', url: 'https://cdn.cboe.com/resources/options/Cboe2026OPTIONSCalendar.pdf', verifiedAt: VERIFIED_AT },
  fed: { name: 'Federal Reserve · FOMC calendars', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', verifiedAt: VERIFIED_AT },
  cpi: { name: 'BLS · CPI release schedule', url: 'https://www.bls.gov/schedule/news_release/cpi.htm', verifiedAt: VERIFIED_AT },
  nfp: { name: 'BLS · Employment Situation schedule', url: 'https://www.bls.gov/schedule/news_release/empsit.htm', verifiedAt: VERIFIED_AT },
  treasury: { name: 'US Treasury · Quarterly Refunding', url: 'https://home.treasury.gov/policy-issues/financing-the-government/quarterly-refunding/most-recent-quarterly-refunding-documents/', verifiedAt: VERIFIED_AT },
  russell: { name: 'FTSE Russell · Reconstitution calendar', url: 'https://www.lseg.com/en/ftse-russell/russell-reconstitution', verifiedAt: VERIFIED_AT },
  election: { name: 'FEC · 2026 election dates', url: 'https://www.fec.gov/documents/5910/2026pdates.pdf', verifiedAt: VERIFIED_AT },
  irs: { name: 'IRS · IRC 4982 distribution rules', url: 'https://www.irs.gov/irb/2018-39_IRB', verifiedAt: VERIFIED_AT },
  tax: { name: 'IRS · Publication 509 (2026)', url: 'https://www.irs.gov/publications/p509', verifiedAt: VERIFIED_AT },
  model: { name: 'ICMF 需求手册 · 待验证观察规则', url: '', verifiedAt: VERIFIED_AT },
};

/** Official dates are a reviewed snapshot, never an extrapolated monthly formula. */
export const FOMC_DATES: Record<number, string[]> = {
  2025: ['01-29','03-19','05-07','06-18','07-30','09-17','10-29','12-10'],
  2026: ['01-28','03-18','04-29','06-17','07-29','09-16','10-28','12-09'],
};

// These are release dates, not the reference month. Earlier months are deliberately
// absent: the live BLS schedule only exposes the reviewed future snapshot here.
export const CPI_DATES: Record<number, string[]> = {
  2026: ['11-10', '12-10'],
  2027: ['01-13','02-11','03-10','04-13','05-12','06-10','07-14','08-11','09-14','10-14','11-10','12-10'],
};
export const NFP_DATES: Record<number, string[]> = {
  2026: ['11-06', '12-04'],
  2027: ['01-08','02-05','03-05','04-02','05-07','06-04','07-02','08-06','09-03','10-08','11-05','12-03'],
};

export const DATA_COVERAGE = {
  snapshot: VERIFIED_AT,
  tradingCalendar: '2025–2030 按 NYSE 常规休市规则推算；已纳入 2025-01-09 临时休市。2025–2028 常规表已核对，远期及临时调整需复核。观察阶段以交易日为端点，区间内可含周末。',
  macro: 'FOMC：2025–2026；CPI / 非农：2026 年 11 月起至 2027 年末；QRA：2026 年 11 月。未覆盖日期不会自动编造。',
  institutional: '养老金、税损和季节性窗口仅为研究假设，不代表已观测资金流，也不构成方向预测。',
  live: '未连接实时行情、期权链、GEX、MOC、信贷或企业财报数据。',
};
