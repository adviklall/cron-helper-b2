// Cron logic for the page. Reads the five-field format described in crontab(5).

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
// The calendar repeats every 400 years, so if nothing matches in that span, nothing ever will.
const SEARCH_DAYS = 146_097;
const EPOCH = "1970-01-01T00:00:00Z";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const FIELDS = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, aliases: MONTH_NAMES.map((n) => n.slice(0, 3).toLowerCase()) },
  { name: "day of week", min: 0, max: 7, aliases: DAY_NAMES.map((n) => n.slice(0, 3).toLowerCase()), sevenIsSunday: true },
];

/**
 * The next times a cron line fires, strictly after `from`, in UTC.
 * @param {string} expression  a five-field cron line, e.g. "0 9 * * 1-5"
 * @param {string} from        an ISO date-time, e.g. "2026-03-06T12:00:00Z"
 * @param {number} count       how many run times to return
 * @returns {string[]}         ISO strings, e.g. "2026-03-09T09:00:00.000Z"
 */
export function nextRuns(expression, from, count) {
  const cron = parse(expression);
  const fromMs = Date.parse(from);
  if (Number.isNaN(fromMs)) throw new Error(`"${from}" is not a valid date and time.`);

  const first = Math.floor(fromMs / MINUTE_MS) * MINUTE_MS + MINUTE_MS;
  const firstDay = Math.floor(first / DAY_MS) * DAY_MS;
  const runs = [];
  for (let day = firstDay; day < firstDay + SEARCH_DAYS * DAY_MS && runs.length < count; day += DAY_MS) {
    if (!dayMatches(cron, new Date(day))) continue;
    for (const hour of cron.hour.values) {
      for (const minute of cron.minute.values) {
        const time = day + hour * HOUR_MS + minute * MINUTE_MS;
        if (time >= first && runs.length < count) runs.push(new Date(time).toISOString());
      }
    }
  }
  return runs;
}

/**
 * A plain-English sentence for a cron line, e.g. "At 09:00 on Monday through Friday".
 * @param {string} expression
 * @returns {string}
 */
export function describe(expression) {
  const cron = parse(expression);
  const sentence = [timeText(cron), dayText(cron)].filter(Boolean).join(" ");
  if (nextRuns(expression, EPOCH, 1).length === 0) {
    return `${sentence}, but this will never run because no such date exists`;
  }
  return sentence;
}

const SHORTCUTS = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

function parse(expression) {
  let text = expression.trim();
  if (text.startsWith("@")) {
    const shortcut = SHORTCUTS[text.toLowerCase()];
    if (!shortcut) throw new Error(`"${text}" is not a supported shortcut. Try @hourly, @daily, @weekly, @monthly or @yearly.`);
    text = shortcut;
  }
  const parts = text === "" ? [] : text.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(
      `A cron line needs 5 fields (minute, hour, day of month, month, day of week), but this one has ${parts.length}.`,
    );
  }
  const [minute, hour, dom, month, dow] = FIELDS.map((field, i) => parseField(parts[i], field));
  return { minute, hour, dom, month, dow };
}

function parseField(text, field) {
  const values = new Set();
  for (const item of text.split(",")) {
    const [range, stepText, ...extraSlashes] = item.split("/");
    if (range === "" || extraSlashes.length > 0 || (stepText !== undefined && !/^\d+$/.test(stepText) || Number(stepText) === 0)) {
      throw new Error(`"${item}" is not a valid ${field.name}.`);
    }
    const step = stepText === undefined ? 1 : Number(stepText);

    let lo = field.min;
    let hi = field.max;
    if (range !== "*") {
      const [start, end, ...extraDashes] = range.split("-");
      if (extraDashes.length > 0) throw new Error(`"${item}" is not a valid ${field.name}.`);
      lo = parseValue(start, field);
      if (end !== undefined) hi = parseValue(end, field);
      else if (stepText === undefined) hi = lo;
    }
    if (lo < field.min || hi > field.max) {
      throw new Error(`"${item}" is out of range for ${field.name} (${field.min} to ${field.max}).`);
    }
    if (lo > hi) throw new Error(`"${item}" goes backwards; put the smaller number first.`);

    for (let v = lo; v <= hi; v += step) {
      values.add(field.sevenIsSunday && v === 7 ? 0 : v);
    }
  }
  return { field, values: [...values].sort((a, b) => a - b), starred: text.startsWith("*") };
}

function parseValue(token, field) {
  const alias = field.aliases?.indexOf(token.toLowerCase()) ?? -1;
  if (alias >= 0) return alias + field.min;
  if (!/^\d+$/.test(token)) throw new Error(`"${token}" is not a valid ${field.name}.`);
  return Number(token);
}

function dayMatches(cron, date) {
  if (!cron.month.values.includes(date.getUTCMonth() + 1)) return false;
  const domOk = cron.dom.values.includes(date.getUTCDate());
  const dowOk = cron.dow.values.includes(date.getUTCDay());
  // As in cron itself: if either day field is "*", both must match; otherwise either one may.
  return cron.dom.starred || cron.dow.starred ? domOk && dowOk : domOk || dowOk;
}

function isFull({ field, values }) {
  // 7 is Sunday again, so day of week has seven distinct values, not eight.
  const size = field.sevenIsSunday ? 7 : field.max - field.min + 1;
  return values.length === size;
}

function isSingle({ values }) {
  return values.length === 1;
}

// The step if the values are every Nth value starting at the field's minimum, e.g. 15 for 0,15,30,45.
function stepOf({ field, values }) {
  if (isFull({ field, values })) return 1;
  if (values.length < 2 || values[0] !== field.min) return null;
  const step = values[1] - values[0];
  const every = [];
  for (let v = field.min; v <= field.max; v += step) every.push(v);
  return every.length === values.length && every.every((v, i) => v === values[i]) ? step : null;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Turns [1, 2, 3, 5] into "1 through 3 and 5", using `label` to name each value.
function words(values, label = String) {
  const runs = [];
  for (const v of values) {
    const last = runs[runs.length - 1];
    if (last && last.end === v - 1) last.end = v;
    else runs.push({ start: v, end: v });
  }
  const pieces = runs.map(({ start, end }) => {
    if (start === end) return label(start);
    if (end === start + 1) return `${label(start)} and ${label(end)}`;
    return `${label(start)} through ${label(end)}`;
  });
  if (pieces.length === 1) return pieces[0];
  return `${pieces.slice(0, -1).join(", ")} and ${pieces[pieces.length - 1]}`;
}

function timeText({ minute, hour }) {
  if (isSingle(minute) && isSingle(hour)) {
    return `At ${pad2(hour.values[0])}:${pad2(minute.values[0])}`;
  }
  if (isFull(hour) && isSingle(minute)) {
    return minute.values[0] === 0 ? "At the top of every hour" : `At ${minute.values[0]} minutes past every hour`;
  }

  const minuteStep = stepOf(minute);
  let minutePhrase;
  if (isFull(minute)) minutePhrase = "every minute";
  else if (minuteStep) minutePhrase = `every ${minuteStep} minutes`;
  else if (isSingle(minute)) minutePhrase = `at minute ${minute.values[0]}`;
  else minutePhrase = `at minutes ${words(minute.values)}`;

  let hourPhrase = "";
  const hourStep = stepOf(hour);
  if (!isFull(hour)) {
    if (hourStep) hourPhrase = `every ${hourStep} hours`;
    else hourPhrase = `during ${isSingle(hour) ? "hour" : "hours"} ${words(hour.values)}`;
  } else if (!minuteStep && !isFull(minute)) {
    hourPhrase = "of every hour";
  }

  return capitalize([minutePhrase, hourPhrase].filter(Boolean).join(" "));
}

function dayText({ dom, month, dow }) {
  const parts = [];
  const domText = isFull(dom) ? null : `${dom.values.length > 1 ? "days" : "day"} ${words(dom.values)} of the month`;
  const dowText = isFull(dow) ? null : words(dow.values, (v) => DAY_NAMES[v]);
  if (domText && dowText) parts.push(`on ${domText} or on ${dowText}`);
  else if (domText) parts.push(`on ${domText}`);
  else if (dowText) parts.push(`on ${dowText}`);
  if (!isFull(month)) parts.push(`in ${words(month.values, (v) => MONTH_NAMES[v - 1])}`);
  return parts.join(" ");
}
