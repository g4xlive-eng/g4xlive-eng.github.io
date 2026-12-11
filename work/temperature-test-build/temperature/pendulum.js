"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.temperatureBand = temperatureBand;
exports.describePendulum = describePendulum;
function temperatureBand(score) {
    if (score == null || !Number.isFinite(score) || score < 0 || score > 100)
        return "未知";
    return score <= 20 ? "冰点" : score <= 40 ? "偏冷" : score <= 60 ? "中性" : score <= 80 ? "偏热" : "过热";
}
function describePendulum(input, sessions = 20, threshold = 3) {
    // Keep null observations in the timeline: a missing date must not disappear
    // and make a flat path or a five-session comparison look complete.
    const ordered = [...new Map(input.filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.date)).map(p => [p.date, {
                date: p.date, score: temperatureBand(p.score) === "未知" ? null : p.score,
            }])).values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-(sessions + 1));
    const first = ordered[0] ?? null;
    const last = ordered.at(-1) ?? null;
    const values = ordered.flatMap(p => p.score === null ? [] : [p.score]);
    const delta = first?.score != null && last?.score != null && ordered.length >= 2 ? last.score - first.score : null;
    const range = values.length ? Math.max(...values) - Math.min(...values) : null;
    const gaps = values.length !== ordered.length;
    const sufficient = ordered.length >= 3 && !gaps;
    const complete = ordered.length === sessions + 1 && !gaps;
    const recentBase = ordered.at(-3);
    const recentDelta = last?.score != null && recentBase?.score != null && !gaps ? last.score - recentBase.score : null;
    let status = "unknown";
    let label = gaps ? "历史有缺口，摆动待确认" : "历史不足，摆动待确认";
    if (sufficient && delta !== null && range !== null) {
        if (delta >= threshold) {
            status = "warming";
            label = "向暖侧摆动";
        }
        else if (delta <= -threshold) {
            status = "cooling";
            label = "向冷侧摆动";
        }
        else if (range >= threshold) {
            status = "oscillating";
            label = "区间往返摆动";
        }
        else if (values.every(v => v > 40 && v <= 60)) {
            status = "stable-middle";
            label = "中间稳定 · 无明显摆动";
        }
        else if (values.every(v => v <= 40)) {
            status = "stable-cold";
            label = "低温侧停留 · 无明显摆动";
        }
        else if (values.every(v => v > 60)) {
            status = "stable-hot";
            label = "高温侧停留 · 无明显摆动";
        }
        else {
            status = "edge";
            label = "温区边界小幅波动";
        }
    }
    const reversal = status === "warming" && recentDelta !== null && recentDelta <= -threshold
        ? "最近两个交易日回摆向冷"
        : status === "cooling" && recentDelta !== null && recentDelta >= threshold
            ? "最近两个交易日回摆向暖" : null;
    return { points: ordered, first, last, delta, range, status, label, reversal, complete, gaps,
        observedSessions: Math.max(0, ordered.length - 1), requestedSessions: sessions,
        coverageNote: complete ? `近 ${sessions} 个交易日` : `仅覆盖 ${Math.max(0, ordered.length - 1)} 个交易日间隔${gaps ? "，存在缺测" : "，历史不足"}`,
    };
}
