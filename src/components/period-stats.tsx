import { asRecord } from "@/lib/values";

export type PeriodCounts = { today: number; thisMonth: number; thisYear: number; allTime: number };

/** Reads the API's period counts; anything unexpected becomes null so the strip shows dashes instead of lying. */
export function parsePeriodCounts(value: unknown): PeriodCounts | null {
  const row = asRecord(value);
  const read = (key: string) => (typeof row[key] === "number" && Number.isFinite(row[key]) ? (row[key] as number) : null);
  const today = read("today");
  const thisMonth = read("thisMonth");
  const thisYear = read("thisYear");
  const allTime = read("allTime");
  if (today === null || thisMonth === null || thisYear === null || allTime === null) return null;
  return { today, thisMonth, thisYear, allTime };
}

const number = new Intl.NumberFormat("en-GB");

/**
 * Four small cards chained into one strip: today, this month, this year, all time. Periods start at 00:00 UTC,
 * the same clock the rest of the admin shows. `scope` says what the counts cover, so a filtered strip is never
 * mistaken for the whole platform.
 */
export function PeriodStats({ title, counts, scope }: { title: string; counts: PeriodCounts | null; scope: string }) {
  const cells: Array<[string, number | undefined]> = [
    ["Today", counts?.today],
    ["This month", counts?.thisMonth],
    ["This year", counts?.thisYear],
    ["All time", counts?.allTime],
  ];
  return (
    <section className="ops-period-strip" aria-label={`${title}, ${scope}`}>
      <header>
        <span>{title}</span>
        <small>{scope}</small>
      </header>
      <dl>
        {cells.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value === undefined ? "—" : number.format(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
