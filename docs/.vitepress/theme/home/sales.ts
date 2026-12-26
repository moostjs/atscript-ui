/** The sales behind the drawing of `AnalyticsSection.vue`: every number of it is added up from these. */
interface Sale {
  country: string;
  channel: string;
  /** From January 2025 on. */
  month: number;
  /** Amounts in cents, so that sums are exact. */
  revenue: number;
  pieces: number;
  shipping: number;
}
export type Measure = "revenue" | "pieces" | "shipping";

/** The revenue of 18 months in hundreds of euros. All together grow, France does not. */
const COUNTRIES = [
  {
    name: "Austria",
    web: 0.35,
    price: 47,
    postage: [0.041, 0.041],
    revenue: [19, 18, 21, 20, 22, 23, 24, 25, 22, 21, 26, 31, 21, 19, 22, 21, 23, 22],
  },
  {
    name: "France",
    web: 0.41,
    price: 55,
    postage: [0.044, 0.042],
    revenue: [71, 69, 74, 72, 70, 73, 68, 52, 66, 71, 80, 86, 72, 68, 66, 61, 58, 55],
  },
  {
    name: "Germany",
    web: 0.62,
    price: 42,
    postage: [0.031, 0.037],
    revenue: [78, 74, 88, 86, 95, 99, 97, 82, 93, 104, 124, 139, 84, 79, 104, 112, 131, 148],
  },
  {
    name: "Netherlands",
    web: 0.7,
    price: 38,
    postage: [0.028, 0.032],
    revenue: [38, 36, 41, 43, 42, 46, 44, 39, 43, 47, 56, 62, 40, 42, 49, 51, 57, 65],
  },
];
const CHANNELS = ["Store", "Web shop"];

const SALES: Sale[] = COUNTRIES.flatMap(({ name, web, price, postage, revenue }, c) =>
  revenue.flatMap((hundreds, month) =>
    CHANNELS.map((channel, i) => {
      // Nobody sells for round numbers.
      const odd = ((c * 7 + i * 5 + month * 11) % 13) - 6;
      const cents = Math.round(hundreds * 10_000 * (i ? web : 1 - web) * (1 + odd / 150)) + odd * 7;
      return {
        country: name,
        channel,
        month,
        revenue: cents,
        // Some months sell more of the cheap things.
        pieces: Math.round(cents / 100 / price / (1 + (((month * 5) % 7) - 3) / 30)),
        shipping: Math.round(cents * postage[month < 12 ? 0 : 1] * (1 - odd / 90)),
      };
    }),
  ),
);

/** January 2026, the first of the six months that the page shows. */
const FIRST = 12;
const SHOWN = [0, 1, 2, 3, 4, 5];
const MONTHS = ["January", "February", "March", "April", "May", "June"];
const DAYS = [31, 28, 31, 30, 31, 30];

/** What the visitor has clicked. A month is one of the six. */
export interface Choice {
  measure: Measure;
  country?: string;
  month?: number;
}
/** Which sales count; all months between the two. */
interface Part {
  country?: string;
  channel?: string;
  from: number;
  to: number;
}

function sum(measure: Measure, { country, channel, from, to }: Part): number {
  let result = 0;
  for (const sale of SALES) {
    if (sale.month < from || sale.month > to) continue;
    if ((country && sale.country !== country) || (channel && sale.channel !== channel)) continue;
    result += sale[measure];
  }
  return result;
}

const money = (digits: number, options: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    ...options,
  });
const exact = money(2);
const whole = money(0);
const count = new Intl.NumberFormat("en-US");
const short = { notation: "compact", maximumSignificantDigits: 3 } as const;
const shortMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", ...short });
const shortCount = new Intl.NumberFormat("en-US", short);

const text = (measure: Measure, value: number) =>
  measure === "pieces" ? count.format(value) : exact.format(value / 100);
/** As the tiles write it: no cents from 1,000 on. */
const largeText = (measure: Measure, value: number) =>
  measure === "pieces" || value < 100_000
    ? text(measure, value)
    : whole.format(Math.round(value / 100));

const range = (from: number, to: number, year: number) =>
  from === to
    ? `${MONTHS[from].slice(0, 3)} 1 – ${DAYS[to]}, ${year}`
    : `${MONTHS[from].slice(0, 3)} 1 – ${MONTHS[to].slice(0, 3)} ${DAYS[to]}, ${year}`;

export const MEASURES = [
  { measure: "revenue", label: "Revenue", ref: "EUR", better: 1 },
  { measure: "pieces", label: "Pieces", ref: "", better: 1 },
  { measure: "shipping", label: "Shipping cost", ref: "EUR", better: -1 },
] as const;

/** Good, or how bad: as the tiles judge with `better`. */
function judge(change: number, better: number) {
  if (Math.abs(change) < 0.005) return "neutral";
  if (change * better > 0) return "good";
  return Math.abs(change) <= 0.05 ? "warning" : "error";
}
function percent(change: number): string {
  const digits = Math.abs(change) < 0.0995 ? 1 : 0;
  return `${change > 0 ? "+" : ""}${(change * 100).toFixed(digits)}%`;
}

/** The axis of the months, in at most four steps. */
function axis(measure: Measure, max: number) {
  const scale = measure === "pieces" ? 1 : 100;
  const top = max / scale;
  let power = 10 ** Math.floor(Math.log10(top) - 1);
  for (; ; power *= 10) {
    for (const digit of [1, 2, 2.5, 5]) {
      const step = digit * power;
      const steps = Math.ceil(top / step);
      if (steps > 4) continue;
      const format = measure === "pieces" ? shortCount : shortMoney;
      const ticks = Array.from({ length: steps + 1 }, (_, i) => ({
        text: format.format(i * step),
        place: (i / steps) * 100,
      }));
      return { max: steps * step * scale, ticks };
    }
  }
}

/** All that the drawing says about one choice. */
export function sales({ measure, country, month }: Choice) {
  const [first, last] = month === undefined ? [SHOWN[0], SHOWN[5]] : [month, month];
  const period = { from: FIRST + first, to: FIRST + last };
  const before = { from: first, to: last };

  const tiles = MEASURES.map((tile) => {
    const value = sum(tile.measure, { country, ...period });
    const old = sum(tile.measure, { country, ...before });
    const change = value / old - 1;
    // The twelve months up to the last one, from zero.
    const line = Array.from({ length: 12 }, (_, i) => {
      const at = period.to - 11 + i;
      return sum(tile.measure, { country, from: at, to: at });
    });
    const top = Math.max(...line);
    const points = line.map((point, i) => `${(i / 11) * 100} ${100 - (point / top) * 94}`);
    return {
      ...tile,
      text: largeText(tile.measure, value),
      from: `from ${largeText(tile.measure, old)}`,
      change: percent(change),
      status: judge(change, tile.better),
      line: `M${points.join("L")}`,
      end: 100 - (line[11] / top) * 94,
    };
  });

  const byMonth = SHOWN.map((at) => sum(measure, { country, from: FIRST + at, to: FIRST + at }));
  const { max, ticks } = axis(measure, Math.max(...byMonth));
  const months = byMonth.map((value, at) => ({
    key: at,
    name: `${MONTHS[at]} 2026`,
    text: text(measure, value),
    share: (value / max) * 100,
  }));

  const byCountry = COUNTRIES.map(({ name }) => ({
    key: name,
    value: sum(measure, { country: name, ...period }),
  })).toSorted((a, b) => b.value - a.value);
  const countries = byCountry.map(({ key, value }) => ({
    key,
    name: key,
    text: text(measure, value),
    share: (value / byCountry[0].value) * 100,
  }));

  const cells = (part: Omit<Part, "from" | "to">) =>
    MEASURES.map((of) => text(of.measure, sum(of.measure, { ...part, ...period })));
  const groups = COUNTRIES.filter(({ name }) => !country || name === country).map(({ name }) => ({
    name,
    cells: cells({ country: name }),
    channels: CHANNELS.map((channel) => ({
      name: channel,
      cells: cells({ country: name, channel }),
    })),
  }));

  return {
    period: range(first, last, 2026),
    before: range(first, last, 2025),
    tiles,
    ticks,
    months,
    countries,
    groups,
    total: cells({ country }),
  };
}
