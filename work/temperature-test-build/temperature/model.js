"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCORING_VERSION = void 0;
exports.isCloudTemperatureSnapshot = isCloudTemperatureSnapshot;
exports.completedSessionDate = completedSessionDate;
exports.cloudSnapshotFreshness = cloudSnapshotFreshness;
exports.filterTemperatureStocks = filterTemperatureStocks;
exports.validTemperatureHistory = validTemperatureHistory;
exports.dimensionExpired = dimensionExpired;
exports.pct = pct;
exports.number = number;
const us_trading_calendar_1 = require("../shared/us-trading-calendar");
exports.SCORING_VERSION = 'regular-v2-20260905';
function isCloudTemperatureSnapshot(input) {
    if (!input || typeof input !== 'object')
        return false;
    const s = input;
    return s.policy === 'COMPLETED_REGULAR_SESSION_ONLY' && typeof s.generatedAt === 'string' && typeof s.analysisAsOf === 'string'
        && typeof s.provider === 'string' && Array.isArray(s.stocks) && s.stocks.every(v => typeof v.ticker === 'string' && typeof v.name === 'string' && v.analysis && typeof v.asOf === 'string')
        && Array.isArray(s.sectors) && !!s.environment && Array.isArray(s.failures);
}
function completedSessionDate(now = new Date()) {
    const c = (0, us_trading_calendar_1.getRegularSessionContext)(now);
    if (!c.calendarKnown || !c.expectedDate)
        return null;
    let date = c.expectedDate;
    if (date === c.dateKey && c.minutes < c.closeMinutes)
        date = (0, us_trading_calendar_1.shiftCalendarDate)(date, -1);
    for (let i = 0; i < 14 && (0, us_trading_calendar_1.isUsTradingDate)(date) === false; i++)
        date = (0, us_trading_calendar_1.shiftCalendarDate)(date, -1);
    return (0, us_trading_calendar_1.isUsTradingDate)(date) === true ? date : null;
}
function cloudSnapshotFreshness(snapshot, now = new Date()) {
    const expected = completedSessionDate(now);
    const eligible = snapshot.stocks.filter(s => s.assetType === '股票' || s.assetType === 'ETF');
    const current = expected ? eligible.filter(s => s.asOf === expected && !snapshot.failures.some(f => f.ticker === s.ticker)).length : 0;
    const stale = expected ? eligible.filter(s => s.asOf < expected).length : 0;
    const state = !expected ? 'unknown' : snapshot.isIntraday || stale > 0 || current < eligible.length ? 'stale' : 'current';
    return { state, expected, current, stale, eligible: eligible.length,
        message: !expected ? '交易日历超出已核验范围，数据新鲜度未知。' : state === 'stale' ? `当前展示历史快照；最近应有完整常规盘日期 ${expected}。` : `已达到 ${expected} 完整常规盘；并非逐笔实时行情。` };
}
function filterTemperatureStocks(stocks, options) {
    const query = options.search.trim().toLowerCase();
    const result = stocks.filter(s => (!query || `${s.ticker} ${s.name} ${s.sectorName}`.toLowerCase().includes(query))
        && (options.sector === 'all' || s.sectorId === options.sector) && (options.stage === 'all' || s.stage === options.stage)
        && (options.scope === 'all' || s.scanScope === options.scope)
        && (options.risk === 'all' || (options.risk === 'pending' ? s.riskVerification !== 'verified' : s.riskGate === options.risk && (options.risk === 'red' || s.riskVerification === 'verified')))
        && (!options.changedOnly || Math.abs((s.temperature ?? 0) - (s.previousTemperature ?? s.temperature ?? 0)) >= 6 || Math.abs(s.dayReturn ?? 0) >= 3 || s.riskGate === 'red'));
    const value = (s) => options.sort === 'temperature' ? s.temperature : options.sort === 'week' ? s.weekReturn : options.sort === 'relative' ? s.relativeWeek : s.temperature == null || s.previousTemperature == null ? null : Math.abs(s.temperature - s.previousTemperature);
    return result.sort((a, b) => { if (options.sort === 'ticker')
        return a.ticker.localeCompare(b.ticker) * (options.ascending ? 1 : -1); const x = value(a), y = value(b); if (x == null && y == null)
        return a.ticker.localeCompare(b.ticker); if (x == null)
        return 1; if (y == null)
        return -1; return (x - y) * (options.ascending ? 1 : -1) || a.ticker.localeCompare(b.ticker); });
}
function validTemperatureHistory(history, asOf, version, failed = false) {
    if (!history || failed || !version || history.scoringVersion !== version || !history.source || !Array.isArray(history.points))
        return undefined;
    const points = history.points;
    if (!points.length || points.at(-1)?.date !== asOf || points.some((p, i) => !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || (i > 0 && p.date <= points[i - 1].date) || p.score !== null && (!Number.isFinite(p.score) || p.score < 0 || p.score > 100)))
        return undefined;
    return history;
}
function dimensionExpired(value, now = new Date()) {
    return value.expired === true || !!(value.validUntil && value.validUntil < now.toISOString().slice(0, 10));
}
function pct(value, digits = 2) { return value == null || !Number.isFinite(value) ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`; }
function number(value, digits = 1) { return value == null || !Number.isFinite(value) ? '—' : value.toFixed(digits); }
