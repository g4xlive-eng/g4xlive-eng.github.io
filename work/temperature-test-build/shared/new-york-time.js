"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNewYorkTimeParts = getNewYorkTimeParts;
const NEW_YORK_TIME_ZONE = "America/New_York";
function getNewYorkTimeParts(date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: NEW_YORK_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(date);
    const value = (type) => parts.find((part) => part.type === type)?.value ?? "";
    return {
        dateKey: `${value("year")}-${value("month")}-${value("day")}`,
        weekday: value("weekday"),
        hour: Number(value("hour")),
        minute: Number(value("minute")),
    };
}
