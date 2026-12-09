import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRuns, describe } from "../src/cron.js";

test("module exports the two functions", () => {
  assert.equal(typeof nextRuns, "function");
  assert.equal(typeof describe, "function");
});

test("weekdays at nine, starting on a Friday afternoon", () => {
  assert.deepEqual(nextRuns("0 9 * * 1-5", "2026-03-06T12:00:00Z", 2), [
    "2026-03-09T09:00:00.000Z",
    "2026-03-10T09:00:00.000Z",
  ]);
});

test("runs are strictly after the start time", () => {
  assert.deepEqual(nextRuns("0 * * * *", "2026-03-06T12:00:00Z", 2), [
    "2026-03-06T13:00:00.000Z",
    "2026-03-06T14:00:00.000Z",
  ]);
});

test("a start time with seconds rounds up to the next whole minute", () => {
  assert.deepEqual(nextRuns("* * * * *", "2026-03-06T12:00:30Z", 1), ["2026-03-06T12:01:00.000Z"]);
});

test("steps count from the start of the range", () => {
  assert.deepEqual(nextRuns("*/15 * * * *", "2026-03-06T12:07:00Z", 5), [
    "2026-03-06T12:15:00.000Z",
    "2026-03-06T12:30:00.000Z",
    "2026-03-06T12:45:00.000Z",
    "2026-03-06T13:00:00.000Z",
    "2026-03-06T13:15:00.000Z",
  ]);
  assert.deepEqual(nextRuns("1-10/2 * * * *", "2026-03-06T00:00:00Z", 3), [
    "2026-03-06T00:01:00.000Z",
    "2026-03-06T00:03:00.000Z",
    "2026-03-06T00:05:00.000Z",
  ]);
});

test("lists, and 7 as well as 0 meaning Sunday", () => {
  assert.deepEqual(nextRuns("0 0 * * 7", "2026-03-07T00:00:00Z", 1), ["2026-03-08T00:00:00.000Z"]);
  assert.deepEqual(nextRuns("30 6,18 * * *", "2026-03-06T07:00:00Z", 3), [
    "2026-03-06T18:30:00.000Z",
    "2026-03-07T06:30:00.000Z",
    "2026-03-07T18:30:00.000Z",
  ]);
});

test("day of month and day of week combine with OR when both are set", () => {
  // Day 1 of the month, or any Monday. 2026-03-01 is a Sunday.
  assert.deepEqual(nextRuns("0 0 1 * 1", "2026-03-01T00:00:00Z", 6), [
    "2026-03-02T00:00:00.000Z",
    "2026-03-09T00:00:00.000Z",
    "2026-03-16T00:00:00.000Z",
    "2026-03-23T00:00:00.000Z",
    "2026-03-30T00:00:00.000Z",
    "2026-04-01T00:00:00.000Z",
  ]);
});

test("leap day finds the next leap year", () => {
  assert.deepEqual(nextRuns("0 0 29 2 *", "2026-03-01T00:00:00Z", 1), ["2028-02-29T00:00:00.000Z"]);
});

test("a line that can never fire returns no times", () => {
  assert.deepEqual(nextRuns("0 0 30 2 *", "2026-03-01T00:00:00Z", 3), []);
});

test("a count of zero returns nothing", () => {
  assert.deepEqual(nextRuns("* * * * *", "2026-03-01T00:00:00Z", 0), []);
});

test("broken lines say what is wrong", () => {
  assert.throws(() => nextRuns("0 9 * *", "2026-03-01T00:00:00Z", 1), /needs 5 fields.*has 4/);
  assert.throws(() => nextRuns("", "2026-03-01T00:00:00Z", 1), /has 0/);
  assert.throws(() => nextRuns("60 * * * *", "2026-03-01T00:00:00Z", 1), /out of range for minute/);
  assert.throws(() => nextRuns("*/0 * * * *", "2026-03-01T00:00:00Z", 1), /not a valid minute/);
  assert.throws(() => nextRuns("1,,2 * * * *", "2026-03-01T00:00:00Z", 1), /not a valid minute/);
  assert.throws(() => nextRuns("a * * * *", "2026-03-01T00:00:00Z", 1), /not a valid minute/);
  assert.throws(() => nextRuns("5-2 * * * *", "2026-03-01T00:00:00Z", 1), /goes backwards/);
  assert.throws(() => nextRuns("* * * * *", "not a date", 1), /not a valid date/);
});

test("describe gives a plain sentence", () => {
  assert.equal(describe("0 9 * * 1-5"), "At 09:00 on Monday through Friday");
  assert.equal(describe("* * * * *"), "Every minute");
  assert.equal(describe("*/15 * * * *"), "Every 15 minutes");
  assert.equal(describe("0 * * * *"), "At the top of every hour");
  assert.equal(describe("15 */2 * * *"), "At minute 15 every 2 hours");
  assert.equal(describe("0 0 1 1 *"), "At 00:00 on day 1 of the month in January");
  assert.equal(describe("30 14 * * 0,6"), "At 14:30 on Sunday and Saturday");
  assert.equal(describe("0 9 * jan-mar mon-fri"), "At 09:00 on Monday through Friday in January through March");
});

test("describe says when a line will never run", () => {
  assert.match(describe("0 0 30 2 *"), /will never run/);
});

test("month and weekday names work in any letter case, in ranges and lists", () => {
  assert.equal(describe("0 9 * * MON-FRI"), "At 09:00 on Monday through Friday");
  assert.equal(describe("0 9 * * sat,SUN"), "At 09:00 on Sunday and Saturday");
  assert.equal(describe("0 9 * Jan-Mar *"), "At 09:00 in January through March");
  assert.deepEqual(nextRuns("0 0 * dec SUN", "2026-12-01T00:00:00Z", 1), ["2026-12-06T00:00:00.000Z"]);
});

test("7 and 0 both mean Sunday", () => {
  assert.deepEqual(nextRuns("0 0 * * 0", "2026-03-06T12:00:00Z", 1), nextRuns("0 0 * * 7", "2026-03-06T12:00:00Z", 1));
});

test("shortcuts expand to their five-field lines", () => {
  const from = "2026-03-06T12:30:00Z";
  assert.deepEqual(nextRuns("@hourly", from, 1), ["2026-03-06T13:00:00.000Z"]);
  assert.deepEqual(nextRuns("@daily", from, 1), ["2026-03-07T00:00:00.000Z"]);
  assert.deepEqual(nextRuns("@midnight", from, 1), ["2026-03-07T00:00:00.000Z"]);
  assert.deepEqual(nextRuns("@weekly", from, 1), ["2026-03-08T00:00:00.000Z"]);
  assert.deepEqual(nextRuns("@monthly", from, 1), ["2026-04-01T00:00:00.000Z"]);
  assert.deepEqual(nextRuns("@yearly", from, 1), ["2027-01-01T00:00:00.000Z"]);
  assert.deepEqual(nextRuns("@annually", from, 1), ["2027-01-01T00:00:00.000Z"]);
  assert.equal(describe("@daily"), "At 00:00");
});

test("other lines starting with @ are errors", () => {
  assert.throws(() => nextRuns("@reboot", "2026-03-06T12:00:00Z", 1), /not a supported shortcut/);
  assert.throws(() => describe("@every 5m"), /not a supported shortcut/);
});
