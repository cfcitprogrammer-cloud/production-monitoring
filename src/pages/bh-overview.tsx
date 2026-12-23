"use client";

import { useEffect, useMemo, useState } from "react";
import { Label } from "@heroui/react";
import Page from "../ui/_page";
import { supabase } from "../utils/supabase";

type BHOverviewRow = {
  id?: number;
  prod_date: string;
  shift: string;
  op_type: string | null;
  lines_running: string | null;
  cornstarch_used: number | null;
  reworks_used: number | null;
  local_output: number | null;
  export_output: number | null;
  ip_hh: number | null;
  ip_mm: number | null;
  cp_hh: number | null;
  cp_mm: number | null;
  mt_hh: number | null;
  mt_mm: number | null;
  trouble_remarks: string | null;
  trimmings: number | null;
  rejects: number | null;
  sweepings: number | null;
  additional_remarks: string | null;
  submitted_by: string | null;
  created_at?: string;
};

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];
const num = (value: number | null | undefined) => Number(value) || 0;
const fmtShift = (shift: string | null | undefined) => {
  if (!shift) return "-";
  const s = shift.toLowerCase();
  if (s === "day") return "Day";
  if (s === "night") return "Night";
  return shift;
};
const fmt = (value: number | null | undefined) => (value === null || value === undefined ? "-" : Number(value).toLocaleString());
const fmtDowntime = (hh: number | null | undefined, mm: number | null | undefined) => {
  const h = num(hh);
  const m = num(mm);
  if (h === 0 && m === 0) return "-";
  return `${h}h ${m}m`;
};
const minutes = (hh: number | null | undefined, mm: number | null | undefined) => num(hh) * 60 + num(mm);
const countList = (value: string | null | undefined) =>
  (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean).length;
const parseList = (value: string | null | undefined) =>
  (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const ALL_LINES = ["Line 1", "Line 2", "Line 3", "Line 4", "Line 5"];

function LegendRow({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-3 mt-3 text-xs text-gray-600">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: item.color }} />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

function GroupedBarChart({
  data,
  series,
}: {
  data: { label: string; values: number[] }[];
  series: { name: string; color: string }[];
}) {
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  return (
    <div className="w-full">
      <div className="h-72 flex items-end gap-3 border-b border-l border-gray-200 px-2 pb-2 overflow-x-auto">
        {data.map((d) => (
          <div key={d.label} className="flex flex-col items-center gap-2 min-w-[56px] flex-1">
            <div className="w-full h-60 flex items-end justify-center gap-1">
              {d.values.map((v, i) => (
                <div
                  key={series[i]?.name || i}
                  className="w-full max-w-[28px] rounded-t-sm"
                  style={{ height: `${(v / max) * 100}%`, backgroundColor: series[i]?.color || COLORS[i], minHeight: v > 0 ? 2 : 0 }}
                  title={`${series[i]?.name}: ${v.toLocaleString()}`}
                />
              ))}
            </div>
            <div className="text-[10px] text-gray-500 text-center leading-tight break-words max-w-[90px]">{d.label}</div>
          </div>
        ))}
      </div>
      <LegendRow items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

function MultiLineChart({
  data,
  series,
}: {
  data: { label: string; values: number[] }[];
  series: { name: string; color: string }[];
}) {
  const width = 800;
  const height = 280;
  const pad = { top: 16, right: 20, bottom: 34, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  const xFor = (i: number) => pad.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const yFor = (v: number) => pad.top + innerH - (v / max) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[520px]">
        {ticks.map((t) => {
          const y = yFor(t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#e5e7eb" strokeDasharray="4 4" />
              <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#6b7280">
                {t.toLocaleString()}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => (
          <text key={d.label + i} x={xFor(i)} y={height - 8} textAnchor="middle" fontSize="10" fill="#6b7280">
            {d.label.length > 14 ? d.label.slice(0, 14) + "…" : d.label}
          </text>
        ))}
        {series.map((s, si) => {
          const points = data.map((d, i) => `${xFor(i)},${yFor(d.values[si] || 0)}`).join(" ");
          return (
            <g key={s.name}>
              <polyline fill="none" stroke={s.color} strokeWidth="2.5" points={points} />
              {data.map((d, i) => (
                <circle key={s.name + i} cx={xFor(i)} cy={yFor(d.values[si] || 0)} r="3" fill={s.color}>
                  <title>{`${d.label} - ${s.name}: ${(d.values[si] || 0).toLocaleString()}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <LegendRow items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

function DonutChart({
  data,
  colors,
}: {
  data: { name: string; value: number }[];
  colors: string[];
}) {
  const total = data.reduce((a, b) => a + b.value, 0);
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 220 220" className="w-56 h-56">
        <circle cx="110" cy="110" r={radius} fill="none" stroke="#f3f4f6" strokeWidth="28" />
        {total > 0 &&
          data.map((d, i) => {
            const frac = d.value / total;
            const dash = frac * circumference;
            const seg = (
              <circle
                key={d.name}
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke={colors[i % colors.length]}
                strokeWidth="28"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 110 110)"
              >
                <title>{`${d.name}: ${d.value.toLocaleString()}`}</title>
              </circle>
            );
            offset += dash;
            return seg;
          })}
        <text x="110" y="106" textAnchor="middle" fontSize="12" fill="#6b7280">Total</text>
        <text x="110" y="126" textAnchor="middle" fontSize="16" fontWeight="700" fill="#111827">
          {total.toLocaleString()}
        </text>
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-xs text-gray-600">
        {data.map((d, i) => (
          <div key={d.name} className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: colors[i % colors.length] }} />
            <span>{d.name}: {d.value.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function HorizontalBarChart({
  data,
  color,
  valueLabel,
}: {
  data: { name: string; value: number }[];
  color: string;
  valueLabel: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-4">
      {data.map((d) => (
        <div key={d.name}>
          <div className="flex justify-between text-sm mb-1 gap-4">
            <span className="text-gray-700">{d.name}</span>
            <span className="font-medium text-gray-900">{d.value.toLocaleString()} {valueLabel}</span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-3">
            <div className="h-3 rounded-full" style={{ width: `${(d.value / max) * 100}%`, backgroundColor: color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BihonOverviewPage() {
  const [rows, setRows] = useState<BHOverviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedShift, setSelectedShift] = useState<string>("");

  useEffect(() => {
    const fetchOverview = async () => {
      setLoading(true);
      try {
        let query = supabase
          .from("bh_overview")
          .select(
            "id, prod_date, shift, op_type, lines_running, cornstarch_used, reworks_used, local_output, export_output, ip_hh, ip_mm, cp_hh, cp_mm, mt_hh, mt_mm, trouble_remarks, trimmings, rejects, sweepings, additional_remarks, submitted_by, created_at",
          )
          .order("prod_date", { ascending: false })
          .order("created_at", { ascending: false });

        if (dateFrom) query = query.gte("prod_date", dateFrom);
        if (dateTo) query = query.lte("prod_date", dateTo);
        if (selectedShift) query = query.eq("shift", selectedShift);

        const { data, error } = await query;
        if (error) {
          console.error("Error fetching bh_overview:", error.message);
          setRows([]);
          return;
        }
        setRows((data as BHOverviewRow[]) || []);
      } catch (err) {
        console.error("Unexpected error fetching bh_overview:", err);
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    fetchOverview();
  }, [dateFrom, dateTo, selectedShift]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.localOutput += num(row.local_output);
        acc.exportOutput += num(row.export_output);
        acc.cornstarch += num(row.cornstarch_used);
        acc.reworks += num(row.reworks_used);
        acc.trimmings += num(row.trimmings);
        acc.rejects += num(row.rejects);
        acc.sweepings += num(row.sweepings);
        acc.downtime += minutes(row.ip_hh, row.ip_mm) + minutes(row.cp_hh, row.cp_mm) + minutes(row.mt_hh, row.mt_mm);
        return acc;
      },
      { localOutput: 0, exportOutput: 0, cornstarch: 0, reworks: 0, trimmings: 0, rejects: 0, sweepings: 0, downtime: 0 },
    );
  }, [rows]);

  const trendData = useMemo(() => {
    const byKey = new Map<string, { label: string; prod_date: string; shift: string; localOutput: number; exportOutput: number; cornstarch: number; reworks: number; waste: number; linesRunning: number }>();
    for (const row of rows) {
      const date = row.prod_date || "Unknown";
      const shift = (row.shift || "").toLowerCase();
      const key = `${date}__${shift}`;
      const existing = byKey.get(key) || { label: `${date} (${fmtShift(shift)})`, prod_date: date, shift, localOutput: 0, exportOutput: 0, cornstarch: 0, reworks: 0, waste: 0, linesRunning: 0 };
      existing.localOutput += num(row.local_output);
      existing.exportOutput += num(row.export_output);
      existing.cornstarch += num(row.cornstarch_used);
      existing.reworks += num(row.reworks_used);
      existing.waste += num(row.trimmings) + num(row.rejects) + num(row.sweepings);
      existing.linesRunning = Math.max(existing.linesRunning, countList(row.lines_running));
      byKey.set(key, existing);
    }
    return Array.from(byKey.values()).sort((a, b) => {
      const d = a.prod_date.localeCompare(b.prod_date);
      return d !== 0 ? d : a.shift.localeCompare(b.shift);
    });
  }, [rows]);

  const wasteData = useMemo(() => [
    { name: "Trimmings", value: totals.trimmings },
    { name: "Rejects", value: totals.rejects },
    { name: "Sweepings", value: totals.sweepings },
  ], [totals]);

  const downtimeData = useMemo(() => {
    const agg = rows.reduce(
      (acc, row) => {
        acc.inverting += minutes(row.ip_hh, row.ip_mm);
        acc.changing += minutes(row.cp_hh, row.cp_mm);
        acc.machine += minutes(row.mt_hh, row.mt_mm);
        return acc;
      },
      { inverting: 0, changing: 0, machine: 0 },
    );
    return [
      { name: "Inverting Plate", value: agg.inverting },
      { name: "Changing Plate", value: agg.changing },
      { name: "Machine Trouble", value: agg.machine },
    ];
  }, [rows]);

  const materialData = useMemo(() => [
    { name: "Cornstarch", value: totals.cornstarch },
    { name: "Reworks", value: totals.reworks },
  ], [totals]);

  const lineAvailability = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of ALL_LINES) counts.set(l, 0);
    for (const row of rows) {
      for (const item of parseList(row.lines_running)) {
        const normalized = ALL_LINES.find((a) => a.toLowerCase() === item.toLowerCase()) || item;
        counts.set(normalized, (counts.get(normalized) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([name, count]) => ({
      name,
      value: count,
      pct: rows.length > 0 ? Math.round((count / rows.length) * 100) : 0,
    }));
  }, [rows]);

  const hasData = rows.length > 0;
  const outputSeries = [
    { name: "Local Output (kg)", color: "#2563eb" },
    { name: "Export Output (kg)", color: "#16a34a" },
  ];
  const materialSeries = [
    { name: "Cornstarch (kg)", color: "#f59e0b" },
    { name: "Reworks (kg)", color: "#8b5cf6" },
  ];
  const wasteSeries = [{ name: "Total Waste (kg)", color: "#ef4444" }];

  return (
    <Page>
      <div className="p-6 space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Bihon Overview Dashboard</h1>
          <p className="text-default-500">
            Production overview records from <span className="font-medium">bh_overview</span>, with summary charts.
          </p>
        </header>

        <div className="flex gap-4 flex-wrap items-end bg-gray-50 p-4 rounded-lg border border-gray-200 shadow-sm">
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Date From</Label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="border p-2 rounded bg-white h-[40px] text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Date To</Label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="border p-2 rounded bg-white h-[40px] text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Shift</Label>
            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="border p-2 rounded bg-white h-[40px] min-w-[140px] text-sm outline-none"
            >
              <option value="">All shifts</option>
              <option value="day">Day Shift</option>
              <option value="night">Night Shift</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => { setDateFrom(""); setDateTo(""); setSelectedShift(""); }}
            className="bg-white hover:bg-gray-100 text-gray-700 px-4 py-2 rounded h-[40px] text-sm font-medium border border-gray-300 transition-all"
          >
            Clear Filters
          </button>
        </div>

        {loading ? (
          <div className="p-16 text-center border rounded-xl bg-white text-gray-400">Loading bihon overview data...</div>
        ) : !hasData ? (
          <div className="p-16 text-center border rounded-xl bg-white text-gray-400">No bihon overview records found for the selected filters.</div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
              <div className="p-4 bg-blue-50/60 border border-blue-100 rounded-xl">
                <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Local Output</p>
                <p className="text-2xl font-bold text-blue-950 mt-1">{totals.localOutput.toLocaleString()} <span className="text-sm font-normal text-blue-700">kg</span></p>
              </div>
              <div className="p-4 bg-green-50/60 border border-green-100 rounded-xl">
                <p className="text-xs font-semibold text-green-700 uppercase tracking-wider">Export Output</p>
                <p className="text-2xl font-bold text-green-950 mt-1">{totals.exportOutput.toLocaleString()} <span className="text-sm font-normal text-green-700">kg</span></p>
              </div>
              <div className="p-4 bg-amber-50/60 border border-amber-100 rounded-xl">
                <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider">Cornstarch Used</p>
                <p className="text-2xl font-bold text-amber-950 mt-1">{totals.cornstarch.toLocaleString()} <span className="text-sm font-normal text-amber-700">kg</span></p>
              </div>
              <div className="p-4 bg-red-50/60 border border-red-100 rounded-xl">
                <p className="text-xs font-semibold text-red-700 uppercase tracking-wider">Total Waste</p>
                <p className="text-2xl font-bold text-red-950 mt-1">{(totals.trimmings + totals.rejects + totals.sweepings).toLocaleString()} <span className="text-sm font-normal text-red-700">kg</span></p>
              </div>
              <div className="p-4 bg-purple-50/60 border border-purple-100 rounded-xl">
                <p className="text-xs font-semibold text-purple-700 uppercase tracking-wider">Total Downtime</p>
                <p className="text-2xl font-bold text-purple-950 mt-1">{totals.downtime.toLocaleString()} <span className="text-sm font-normal text-purple-700">min</span></p>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="p-4 bg-white border rounded-xl shadow-sm">
                <h2 className="text-lg font-semibold mb-1">Output Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Local and export output by production date/shift.</p>
                <GroupedBarChart data={trendData.map((d) => ({ label: d.label, values: [d.localOutput, d.exportOutput] }))} series={outputSeries} />
              </div>

              <div className="p-4 bg-white border rounded-xl shadow-sm">
                <h2 className="text-lg font-semibold mb-1">Materials Used Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Cornstarch and reworks used by production date/shift.</p>
                <MultiLineChart data={trendData.map((d) => ({ label: d.label, values: [d.cornstarch, d.reworks] }))} series={materialSeries} />
              </div>

              <div className="p-4 bg-white border rounded-xl shadow-sm">
                <h2 className="text-lg font-semibold mb-1">Waste Breakdown</h2>
                <p className="text-sm text-gray-500 mb-4">Total trimmings, rejects, and sweepings for the selected filter.</p>
                <DonutChart data={wasteData} colors={["#f59e0b", "#ef4444", "#6b7280"]} />
              </div>

              <div className="p-4 bg-white border rounded-xl shadow-sm">
                <h2 className="text-lg font-semibold mb-1">Downtime Breakdown</h2>
                <p className="text-sm text-gray-500 mb-4">Total downtime minutes by cause for the selected filter.</p>
                <HorizontalBarChart data={downtimeData} color="#ef4444" valueLabel="min" />
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="p-4 bg-white border rounded-xl shadow-sm xl:col-span-1">
                <h2 className="text-lg font-semibold mb-1">Material Usage</h2>
                <p className="text-sm text-gray-500 mb-4">Cornstarch vs reworks used.</p>
                <DonutChart data={materialData} colors={["#f59e0b", "#8b5cf6"]} />
              </div>

              <div className="p-4 bg-white border rounded-xl shadow-sm xl:col-span-2">
                <h2 className="text-lg font-semibold mb-1">Waste Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Total waste (trimmings + rejects + sweepings) by date/shift.</p>
                <MultiLineChart data={trendData.map((d) => ({ label: d.label, values: [d.waste] }))} series={wasteSeries} />
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="p-4 bg-white border rounded-xl shadow-sm">
                <h2 className="text-lg font-semibold mb-1">Lines Running Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Number of lines running by production date/shift.</p>
                <MultiLineChart data={trendData.map((d) => ({ label: d.label, values: [d.linesRunning] }))} series={[{ name: "Lines Running (count)", color: "#0f766e" }]} />
              </div>

              <div className="p-4 bg-white border rounded-xl shadow-sm">
                <h2 className="text-lg font-semibold mb-1">Line Availability</h2>
                <p className="text-sm text-gray-500 mb-4">How often each line was running across the selected records.</p>
                <div className="space-y-4">
                  {lineAvailability.map((l) => (
                    <div key={l.name}>
                      <div className="flex justify-between text-sm mb-1 gap-4">
                        <span className="text-gray-700">{l.name}</span>
                        <span className="font-medium text-gray-900">{l.value} / {rows.length} ({l.pct}%)</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-3">
                        <div className="h-3 rounded-full bg-teal-600" style={{ width: `${l.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        <div className="space-y-3">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold">Overview Records</h2>
              <p className="text-sm text-gray-500">Detailed rows from <span className="font-medium">bh_overview</span>.</p>
            </div>
            {!loading && hasData && (
              <p className="text-xs text-gray-500">Showing {rows.length} record{rows.length === 1 ? "" : "s"}.</p>
            )}
          </div>

          <div className="overflow-auto border rounded-xl shadow-sm bg-white">
            <table className="w-full text-sm border-collapse min-w-[1400px]">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Date</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Shift</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Op Type</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Lines</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Cornstarch (kg)</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Reworks (kg)</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Local Output (kg)</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Export Output (kg)</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Inverting Plate</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Changing Plate</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Machine Trouble</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Trimmings</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Rejects</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-right">Sweepings</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Trouble Remarks</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Additional Remarks</th>
                  <th className="py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest text-left">Submitted By</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={17} className="p-16 text-center text-gray-400">Loading overview records...</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={17} className="p-16 text-center text-gray-400">No bihon overview records found for the selected filters.</td></tr>
                ) : (
                  rows.map((row, index) => (
                    <tr key={row.id ?? `${row.prod_date}-${row.shift}-${index}`} className="border-b hover:bg-blue-50/40 transition-colors align-top">
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{row.prod_date || "-"}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{fmtShift(row.shift)}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{row.op_type || "-"}</td>
                      <td className="p-3 border-x text-gray-700 min-w-[180px]">{row.lines_running || "-"}</td>
                      <td className="p-3 border-x text-right font-medium text-slate-800">{fmt(row.cornstarch_used)}</td>
                      <td className="p-3 border-x text-right font-medium text-slate-800">{fmt(row.reworks_used)}</td>
                      <td className="p-3 border-x text-right font-medium text-slate-800">{fmt(row.local_output)}</td>
                      <td className="p-3 border-x text-right font-medium text-slate-800">{fmt(row.export_output)}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{fmtDowntime(row.ip_hh, row.ip_mm)}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{fmtDowntime(row.cp_hh, row.cp_mm)}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{fmtDowntime(row.mt_hh, row.mt_mm)}</td>
                      <td className="p-3 border-x text-right text-gray-700">{fmt(row.trimmings)}</td>
                      <td className="p-3 border-x text-right text-gray-700">{fmt(row.rejects)}</td>
                      <td className="p-3 border-x text-right text-gray-700">{fmt(row.sweepings)}</td>
                      <td className="p-3 border-x text-gray-700 min-w-[220px]">{row.trouble_remarks || "-"}</td>
                      <td className="p-3 border-x text-gray-700 min-w-[220px]">{row.additional_remarks || "-"}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{row.submitted_by || "-"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Page>
  );
}
