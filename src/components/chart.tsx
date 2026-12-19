"use client";
import { useId, useMemo, useState } from "react";
import {
  ChartNoAxesCombined,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  Table2,
  Activity,
} from "lucide-react";
import { useWork } from "./provider";
import Link from "next/link";
import { money, dateLabel } from "@/lib/types";
import { indiaDate as day, saleEvents } from "@/lib/business";
type Pt = { x: number; y: number };
function curve(points: Pt[]) {
  return points.reduce((line, p, i) => {
    if (i === 0) return `M${p.x},${p.y}`;
    const prev = points[i - 1],
      mid = (p.x + prev.x) / 2;
    return line + ` C${mid},${prev.y} ${mid},${p.y} ${p.x},${p.y}`;
  }, "");
}
export function BusinessChart({
  title = "Business overview",
}: { title?: string } = {}) {
  const { data } = useWork();
  const [range, setRange] = useState(7);
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/:/g, "");
  const ledger = useMemo(
    () => [
      ...saleEvents(data.entries, data.reversals).map((s) => ({
        kind: "sale",
        date: s.date,
        amount: s.amount,
      })),
      ...data.entries.filter((e) => e.kind === "expense"),
    ],
    [data.entries, data.reversals],
  );
  const points = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const from = day(-range + 1 + Math.floor((i * range) / 7));
        const to = day(-range + Math.floor(((i + 1) * range) / 7));
        const sum = (kind: string) =>
          ledger
            .filter((e) => e.kind === kind && e.date >= from && e.date <= to)
            .reduce((s, e) => s + e.amount, 0);
        return {
          label:
            range === 7
              ? new Date(to + "T12:00:00Z").toLocaleDateString("en-US", {
                  weekday: "short",
                  timeZone: "UTC",
                })
              : dateLabel(to, true),
          date: to,
          from,
          revenue: sum("sale"),
          expense: sum("expense"),
        };
      }),
    [ledger, range],
  );
  const total = points.reduce((a, p) => a + p.revenue, 0);
  const prev = ledger
    .filter(
      (e) =>
        e.kind === "sale" &&
        e.date >= day(-range * 2 + 1) &&
        e.date <= day(-range),
    )
    .reduce((s, e) => s + e.amount, 0);
  const change = prev > 0 ? ((total - prev) / prev) * 100 : null;
  const rangeVals = points.flatMap((p) => [p.revenue, p.expense]);
  const low = Math.min(0, ...rangeVals),
    high = Math.max(0, ...rangeVals);
  const tick = Math.max(1, Math.ceil((high - low) / 3));
  const floor = Math.floor(low / tick) * tick,
    ceiling = floor + Math.max(3, Math.ceil((high - floor) / tick)) * tick;
  const x = (i: number) => 41 + i * 70.8;
  const y = (v: number) => 117 - ((v - floor) / (ceiling - floor)) * 103;
  const ticks = [0, 1, 2, 3].map((i) =>
    Math.round(floor + ((ceiling - floor) * i) / 3),
  );
  const values = (key: "revenue" | "expense") =>
    points.map((p, i) => ({ x: x(i), y: y(p[key]) }));
  const row = hover === null ? null : points[hover];
  const hasRows = ledger.some(
    (e) =>
      (e.kind === "sale" || e.kind === "expense") &&
      e.date >= day(-range + 1) &&
      e.date <= day(),
  );
  return (
    <section className="panel chart-card">
      <div className="panel-heading">
        <h2>
          <span className="panel-icon green">
            <ChartNoAxesCombined size={17} />
          </span>
          {title}
        </h2>
        <div className="chart-controls">
          {hasRows && (
            <button
              className="icon-button chart-mode"
              aria-label={
                view === "chart"
                  ? "View chart data as table"
                  : "View revenue chart"
              }
              title={view === "chart" ? "View data table" : "View chart"}
              onClick={() => {
                setHover(null);
                setView((v) => (v === "chart" ? "table" : "chart"));
              }}
            >
              {view === "chart" ? <Table2 size={14} /> : <Activity size={14} />}
            </button>
          )}
          <div className="small-select">
            <select
              aria-label="Business overview time range"
              value={range}
              onChange={(e) => {
                setRange(Number(e.target.value));
                setHover(null);
              }}
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <ChevronDown size={11} />
          </div>
        </div>
      </div>
      {!hasRows ? (
        <div className="empty-state chart-no-entries">
          <ChartNoAxesCombined size={25} className="text-green" />
          <h3>No transactions in this period</h3>
          <p>Record a sale or expense to see a chart of your ledger.</p>
          <Link className="text-link" href="/business/sales">
            Open sales ledger →
          </Link>
        </div>
      ) : (
        <>
          <div className="chart-metric">
            <div>
              <span className="metric-label">Net sales</span>
              <div className="metric-number">
                {money(total)}
                {change !== null && (
                  <span className={"growth " + (change < 0 ? "negative" : "")}>
                    {change < 0 ? (
                      <TrendingDown size={12} />
                    ) : (
                      <TrendingUp size={12} />
                    )}{" "}
                    {change >= 0 ? "+" : ""}
                    {change.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
            <div className="chart-legend">
              <span>
                <i className="tiny-dot green" />
                Net sales
              </span>
              <span>
                <i className="tiny-dot violet" />
                Expenses
              </span>
            </div>
          </div>
          {view === "table" ? (
            <div
              className="table-scroll chart-data"
              tabIndex={0}
              role="region"
              aria-label="Net sales and expenses, by period"
            >
              <table>
                <caption className="sr-only">
                  Ledger totals for each period in the selected range
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Period (IST)</th>
                    <th scope="col">Net sales</th>
                    <th scope="col">Operating expenses</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.date}>
                      <td>
                        {p.from === p.date
                          ? dateLabel(p.date, true)
                          : dateLabel(p.from, true) +
                            " – " +
                            dateLabel(p.date, true)}
                      </td>
                      <td>{money(p.revenue)}</td>
                      <td>{money(p.expense)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="chart-wrap" onMouseLeave={() => setHover(null)}>
              <svg
                className="chart-svg"
                viewBox="0 0 483 145"
                preserveAspectRatio="none"
                role="group"
                aria-roledescription="interactive line chart"
                aria-label={`Net sales and expenses across ${range} days. Net sales ${money(total)}.`}
              >
                <defs>
                  <linearGradient id={"rev" + uid} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#68d6b9" stopOpacity=".23" />
                    <stop offset="100%" stopColor="#68d6b9" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id={"exp" + uid} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a18ce3" stopOpacity=".12" />
                    <stop offset="100%" stopColor="#a18ce3" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {ticks.map((n, i) => (
                  <g key={i}>
                    <line
                      x1="41"
                      x2="469"
                      y1={y(n)}
                      y2={y(n)}
                      className="chart-gridline"
                    />
                    <text x="0" y={y(n) + 3} className="axis-label">
                      {Math.abs(n) >= 100000
                        ? "₹" + Number((n / 100000).toFixed(1)) + "k"
                        : money(n)}
                    </text>
                  </g>
                ))}
                {(["revenue", "expense"] as const).map((key, i) => (
                  <g key={key}>
                    <path
                      d={curve(values(key)) + ` L${x(6)},${y(0)} L41,${y(0)} Z`}
                      fill={`url(#${i ? "exp" : "rev"}${uid})`}
                    />
                    <path
                      d={curve(values(key))}
                      fill="none"
                      stroke={i ? "#a68be3" : "#6bd6b7"}
                      strokeWidth={i ? "2.1" : "2.6"}
                      strokeLinecap="round"
                    />
                  </g>
                ))}
                {points.map((p, i) => (
                  <g key={p.label + i}>
                    <text
                      className="axis-label"
                      x={x(i)}
                      y="139"
                      textAnchor="middle"
                    >
                      {p.label}
                    </text>
                    <rect
                      x={x(i) - 24}
                      width="48"
                      height="120"
                      y="4"
                      fill="transparent"
                      tabIndex={0}
                      role="button"
                      aria-label={`${p.from} to ${p.date}: revenue ${money(p.revenue)}, expenses ${money(p.expense)}`}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                      onPointerDown={() => setHover(i)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setHover(i);
                        }
                        if (e.key === "Escape") setHover(null);
                      }}
                      onMouseEnter={() => setHover(i)}
                    >
                      <title>{`${p.date}: Revenue ${money(p.revenue)}, Expenses ${money(p.expense)}`}</title>
                    </rect>
                  </g>
                ))}
                {hover !== null && (
                  <g>
                    <line
                      x1={x(hover)}
                      x2={x(hover)}
                      y1="12"
                      y2="117"
                      stroke="#858097"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={x(hover)}
                      cy={y(points[hover].revenue)}
                      r="4"
                      fill="#75e6c6"
                      stroke="var(--surface)"
                      strokeWidth="2"
                    />
                  </g>
                )}
              </svg>
              {row && (
                <div
                  className="chart-tooltip"
                  style={{
                    left: `${Math.min(64, Math.max(4, (hover || 0) * 14))}%`,
                  }}
                >
                  <strong>
                    {row.from !== row.date
                      ? dateLabel(row.from, true) + " – "
                      : ""}
                    {dateLabel(row.date, true)}
                  </strong>
                  <span>Net sales {money(row.revenue)}</span>
                  <span>Expenses {money(row.expense)}</span>
                </div>
              )}
            </div>
          )}
          <div className="chart-period-note">
            {dateLabel(day(-range + 1), true)} – {dateLabel(day(), true)} · IST
            {change !== null ? ` · Change vs previous ${range} days` : ""}
          </div>
        </>
      )}
    </section>
  );
}
