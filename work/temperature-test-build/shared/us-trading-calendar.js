"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HISTORICAL_CALENDAR_SOURCES = exports.TRADING_CALENDAR_SOURCE = void 0;
exports.shiftCalendarDate = shiftCalendarDate;
exports.isUsTradingDate = isUsTradingDate;
exports.getRegularSessionContext = getRegularSessionContext;
const new_york_time_1 = require("./new-york-time");
// Published NYSE / ICE calendars; historical years verified 2026-09-07.
// Includes the exceptional 2025-01-09 Carter day of mourning. Unknown years fail closed.
exports.TRADING_CALENDAR_SOURCE = "https://www.nyse.com/trade/hours-calendars";
exports.HISTORICAL_CALENDAR_SOURCES = [
    "https://ir.theice.com/press/news-details/2019/NYSE-Group-Announces-2020-2021-and-2022-Holiday-and-Early-Closings-Calendar/default.aspx",
    "https://ir.theice.com/press/news-details/2021/NYSE-Group-Announces-2022-2023-and-2024-Holiday-and-Early-Closings-Calendar/default.aspx",
    "https://ir.theice.com/press/news-details/2023/NYSE-Group-Announces-2024-2025-and-2026-Holiday-and-Early-Closings-Calendar/default.aspx",
    "https://ir.theice.com/press/news-details/2024/The-New-York-Stock-Exchange-Will-Close-Markets-on-January-9-to-Honor-the-Passing-of-Former-President-Jimmy-Carter-on-National-Day-of-Mourning/default.aspx",
];
const holidays = {
    "2020": ["01-01", "01-20", "02-17", "04-10", "05-25", "07-03", "09-07", "11-26", "12-25"],
    "2021": ["01-01", "01-18", "02-15", "04-02", "05-31", "07-05", "09-06", "11-25", "12-24"],
    "2022": ["01-17", "02-21", "04-15", "05-30", "06-20", "07-04", "09-05", "11-24", "12-26"],
    "2023": ["01-02", "01-16", "02-20", "04-07", "05-29", "06-19", "07-04", "09-04", "11-23", "12-25"],
    "2024": ["01-01", "01-15", "02-19", "03-29", "05-27", "06-19", "07-04", "09-02", "11-28", "12-25"],
    "2025": ["01-01", "01-09", "01-20", "02-17", "04-18", "05-26", "06-19", "07-04", "09-01", "11-27", "12-25"],
    "2026": ["01-01", "01-19", "02-16", "04-03", "05-25", "06-19", "07-03", "09-07", "11-26", "12-25"],
    "2027": ["01-01", "01-18", "02-15", "03-26", "05-31", "06-18", "07-05", "09-06", "11-25", "12-24"],
    "2028": ["01-17", "02-21", "04-14", "05-29", "06-19", "07-04", "09-04", "11-23", "12-25"],
};
const earlyCloses = new Set(["2020-11-27", "2020-12-24", "2021-11-26", "2022-11-25", "2023-07-03", "2023-11-24", "2024-07-03", "2024-11-29", "2024-12-24", "2025-07-03", "2025-11-28", "2025-12-24", "2026-11-27", "2026-12-24", "2027-11-26", "2028-07-03", "2028-11-24"]);
function shiftCalendarDate(dateKey, days) {
    const date = new Date(dateKey + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}
function isUsTradingDate(dateKey) {
    const dates = holidays[dateKey.slice(0, 4)];
    if (!dates || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Number.isFinite(Date.parse(dateKey + "T12:00:00Z"))
        || new Date(dateKey + "T12:00:00Z").toISOString().slice(0, 10) !== dateKey)
        return null;
    const weekday = new Date(dateKey + "T12:00:00Z").getUTCDay();
    return weekday !== 0 && weekday !== 6 && !dates.includes(dateKey.slice(5));
}
function getRegularSessionContext(now = new Date()) {
    const ny = (0, new_york_time_1.getNewYorkTimeParts)(now);
    const minutes = ny.hour * 60 + ny.minute;
    const closeMinutes = earlyCloses.has(ny.dateKey) ? 780 : 960;
    const todayTrading = isUsTradingDate(ny.dateKey);
    const isOpen = todayTrading === true && minutes >= 570 && minutes < closeMinutes;
    let expectedDate = todayTrading === true && minutes >= 570 ? ny.dateKey : shiftCalendarDate(ny.dateKey, -1);
    for (let i = 0; i < 12 && expectedDate && isUsTradingDate(expectedDate) === false; i++)
        expectedDate = shiftCalendarDate(expectedDate, -1);
    if (!expectedDate || isUsTradingDate(expectedDate) !== true || todayTrading === null)
        expectedDate = null;
    return { dateKey: ny.dateKey, minutes, closeMinutes, isOpen, expectedDate, calendarKnown: todayTrading !== null };
}
