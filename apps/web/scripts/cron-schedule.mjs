// Pure schedule matching for run-crons.mjs. Supports what vercel.json uses:
// five UTC fields made of `*`, `*/n`, `a`, `a-b` and comma lists of those.

function fieldMatches(field, value) {
  return field.split(",").some((part) => {
    if (part === "*") return true;
    const step = part.match(/^\*\/(\d+)$/);
    if (step) return value % Number(step[1]) === 0;
    const range = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!range) throw new Error(`Unsupported cron field "${field}"`);
    const from = Number(range[1]);
    return value >= from && value <= Number(range[2] ?? from);
  });
}

export function matches(schedule, date) {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error(`Unsupported cron schedule "${schedule}"`);
  const values = [
    date.getUTCMinutes(),
    date.getUTCHours(),
    date.getUTCDate(),
    date.getUTCMonth() + 1,
    date.getUTCDay(),
  ];
  return fields.every((field, i) => fieldMatches(field, values[i]));
}

/** The crons due in the `slotMinutes`-long clock slot that contains `now`. */
export function dueCrons(crons, now, slotMinutes) {
  const slotMs = slotMinutes * 60_000;
  const start = Math.floor(now.getTime() / slotMs) * slotMs;
  const minutes = Array.from({ length: slotMinutes }, (_, i) => new Date(start + i * 60_000));
  return crons.filter((cron) => minutes.some((minute) => matches(cron.schedule, minute)));
}
