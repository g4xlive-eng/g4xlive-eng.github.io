import type { PricePoint } from "./types";
import type { TechnicalScoreBreakdown, TechnicalScoreFactorDefinition, TechnicalScoreFactorId } from "./technical-score";

/** Shared by the calculation and its UI explanation: weights must not be copied into pages. */
export const TECHNICAL_SCORE_FACTORS: readonly TechnicalScoreFactorDefinition[] = [
  { id: "weekReturn", label: "五日收益", nominalWeight: 0.25, formula: "限制到 0—100（50 + 五日涨跌百分数 × 4）", inputs: [{ key: "weekReturnPct", label: "五日涨跌", suffix: "%" }] },
  { id: "monthReturn", label: "二十日收益", nominalWeight: 0.2, formula: "限制到 0—100（50 + 二十日涨跌百分数 × 2）", inputs: [{ key: "monthReturnPct", label: "二十日涨跌", suffix: "%" }] },
  { id: "relativeWeek", label: "相对 SPY 五日强弱", nominalWeight: 0.3, formula: "限制到 0—100（50 + 同日期个股与 SPY 五日涨跌之差 × 5）", inputs: [{ key: "stockWeekReturnPct", label: "同日期个股五日涨跌", suffix: "%" }, { key: "marketWeekReturnPct", label: "同日期 SPY 五日涨跌", suffix: "%" }, { key: "relativeWeekPct", label: "相对差值", suffix: " 个百分点" }] },
  { id: "ma20Position", label: "价格与二十日均线", nominalWeight: 0.15, formula: "最新常规盘价格 ≥ 二十日均线：65 分；低于均线：35 分", inputs: [{ key: "lastClose", label: "最新常规盘价格" }, { key: "average20Close", label: "二十日均线" }] },
  { id: "volumeParticipation", label: "量价参与代理", nominalWeight: 0.1, formula: "限制到 0—100（50 + 五日涨跌方向 ×（成交量比 − 1）× 20）", inputs: [{ key: "volumeRatio", label: "成交量比", suffix: " 倍" }, { key: "weekDirection", label: "五日涨跌方向" }] },
];

const clamp = (value: number) => Math.max(0, Math.min(100, value));
const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export function returnFor(points: PricePoint[], sessions: number) {
  if (points.length <= sessions) return null;
  const current = points.at(-1)?.close;
  const base = points.at(-(sessions + 1))?.close;
  return current && base ? ((current / base) - 1) * 100 : null;
}

export function volumeRatio(points: PricePoint[]) {
  const recent = points.slice(-5).flatMap((point) => point.volume === null ? [] : [point.volume]);
  const prior = points.slice(-25, -5).flatMap((point) => point.volume === null ? [] : [point.volume]);
  const recentAverage = average(recent);
  const priorAverage = average(prior);
  return recent.length === 5 && prior.length >= 15 && recentAverage !== null && priorAverage ? recentAverage / priorAverage : null;
}

/** Current and historical temperature deliberately share this exact calculation. */
export function technicalScore(points: PricePoint[], market: PricePoint[]) {
  const week = returnFor(points, 5);
  const month = returnFor(points, 20);
  const stockDates = new Map(points.map((point) => [point.date, point]));
  const commonMarket = market.filter((point) => stockDates.has(point.date));
  const commonStock = commonMarket.map((point) => stockDates.get(point.date)!);
  const marketWeek = returnFor(commonMarket, 5);
  const stockWeek = returnFor(commonStock, 5);
  const relative = stockWeek !== null && marketWeek !== null ? stockWeek - marketWeek : null;
  const ratio = volumeRatio(points);
  const last = points.at(-1)?.close;
  const avg20 = points.length >= 20 ? average(points.slice(-20).map((point) => point.close)) : null;
  const values: Record<TechnicalScoreFactorId, { value: number | null; rawInputs: Record<string, number | null> }> = {
    weekReturn: { value: week === null ? null : clamp(50 + week * 4), rawInputs: { weekReturnPct: week } },
    monthReturn: { value: month === null ? null : clamp(50 + month * 2), rawInputs: { monthReturnPct: month } },
    relativeWeek: { value: relative === null ? null : clamp(50 + relative * 5), rawInputs: { stockWeekReturnPct: stockWeek, marketWeekReturnPct: marketWeek, relativeWeekPct: relative } },
    ma20Position: { value: last === undefined || avg20 === null ? null : last >= avg20 ? 65 : 35, rawInputs: { lastClose: last ?? null, average20Close: avg20 } },
    volumeParticipation: { value: ratio === null || week === null ? null : clamp(50 + (week >= 0 ? 1 : -1) * (ratio - 1) * 20), rawInputs: { volumeRatio: ratio, weekDirection: week === null ? null : week >= 0 ? 1 : -1 } },
  };
  const components = TECHNICAL_SCORE_FACTORS.map((definition) => {
    const value = values[definition.id].value;
    return value === null ? null : { value, weight: definition.nominalWeight };
  }).filter((item): item is { value: number; weight: number } => item !== null);
  const totalWeight = components.reduce((sum, item) => sum + item.weight, 0);
  // Keep the original reduction order and division, so exposing the breakdown changes no score.
  const score = totalWeight ? components.reduce((sum, item) => sum + item.value * item.weight, 0) / totalWeight : null;
  const breakdown: TechnicalScoreBreakdown = {
    score,
    availableWeight: totalWeight,
    factors: TECHNICAL_SCORE_FACTORS.map((definition) => {
      const input = values[definition.id];
      const available = input.value !== null && totalWeight > 0;
      return {
        id: definition.id,
        rawInputs: input.rawInputs,
        normalizedScore: input.value,
        nominalWeight: definition.nominalWeight,
        effectiveWeight: available ? definition.nominalWeight / totalWeight : 0,
        weightedContribution: available ? input.value! * definition.nominalWeight / totalWeight : null,
      };
    }),
    missingFactorIds: TECHNICAL_SCORE_FACTORS.filter((definition) => values[definition.id].value === null).map((definition) => definition.id),
  };
  return {
    score,
    availableWeight: totalWeight,
    breakdown,
    week, month, relative, ratio,
    above20: last === undefined || avg20 === null ? null : last >= avg20,
  };
}
