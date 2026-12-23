"use client";

import { useEffect, useMemo, useState } from "react";
import { Label } from "@heroui/react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import * as XLSX from "xlsx";
import Page from "../ui/_page";
import { supabase } from "../utils/supabase";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend);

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
const countList = (value: string | null | undefined) => (value || "").split(",").map((s) => s.trim()).filter(Boolean).length;
const parseList = (value: string | null | undefined) => (value || "").split(",").map((s) => s.trim()).filter(Boolean);
const ALL_LINES = ["Line 1", "Line 2", "Line 3", "Line 4", "Line 5"];

const chartCard = "p-4 bg-white border rounded-xl shadow-sm";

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
          .select("id, prod_date, shift, op_type, lines_running, cornstarch_used, reworks_used, local_output, export_output, ip_hh, ip_mm, cp_hh, cp_mm, mt_hh, mt_mm, trouble_remarks, trimmings, rejects, sweepings, additional_remarks, submitted_by, created_at")
          .order("prod_date", { ascending: false })
          .order("created_at", { ascending: false });
        if (dateFrom) query = query.gte("prod_date", dateFrom);
        if (dateTo) query = query.lte("prod_date", dateTo);
        if (selectedShift) query = query.eq("shift", selectedShift);
        const { data, error } = await query;
        if (error) { console.error("Error fetching bh_overview:", error.message); setRows([]); return; }
        setRows((data as BHOverviewRow[]) || []);
      } catch (err) { console.error("Unexpected error fetching bh_overview:", err); setRows([]); }
      finally { setLoading(false); }
    };
    fetchOverview();
  }, [dateFrom, dateTo, selectedShift]);

  const totals = useMemo(() => rows.reduce((acc, row) => {
    acc.localOutput += num(row.local_output);
    acc.exportOutput += num(row.export_output);
    acc.cornstarch += num(row.cornstarch_used);
    acc.reworks += num(row.reworks_used);
    acc.trimmings += num(row.trimmings);
    acc.rejects += num(row.rejects);
    acc.sweepings += num(row.sweepings);
    acc.downtime += minutes(row.ip_hh, row.ip_mm) + minutes(row.cp_hh, row.cp_mm) + minutes(row.mt_hh, row.mt_mm);
    return acc;
  }, { localOutput: 0, exportOutput: 0, cornstarch: 0, reworks: 0, trimmings: 0, rejects: 0, sweepings: 0, downtime: 0 }), [rows]);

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
    return Array.from(byKey.values()).sort((a, b) => { const d = a.prod_date.localeCompare(b.prod_date); return d !== 0 ? d : a.shift.localeCompare(b.shift); });
  }, [rows]);

  const wasteData = useMemo(() => [
    { name: "Trimmings", value: totals.trimmings },
    { name: "Rejects", value: totals.rejects },
    { name: "Sweepings", value: totals.sweepings },
  ], [totals]);

  const downtimeData = useMemo(() => {
    const agg = rows.reduce((acc, row) => {
      acc.inverting += minutes(row.ip_hh, row.ip_mm);
      acc.changing += minutes(row.cp_hh, row.cp_mm);
      acc.machine += minutes(row.mt_hh, row.mt_mm);
      return acc;
    }, { inverting: 0, changing: 0, machine: 0 });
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
    return Array.from(counts.entries()).map(([name, count]) => ({ name, value: count, pct: rows.length > 0 ? Math.round((count / rows.length) * 100) : 0 }));
  }, [rows]);

  const hasData = rows.length > 0;
  const labels = trendData.map((d) => d.label);

  const exportToExcel = () => {
    const exportRows = rows.map((row) => ({
      "Date": row.prod_date || "",
      "Shift": fmtShift(row.shift),
      "Op Type": row.op_type || "",
      "Lines Running": row.lines_running || "",
      "Cornstarch Used (kg)": num(row.cornstarch_used),
      "Reworks Used (kg)": num(row.reworks_used),
      "Local Output (kg)": num(row.local_output),
      "Export Output (kg)": num(row.export_output),
      "Inverting Plate": fmtDowntime(row.ip_hh, row.ip_mm),
      "Changing Plate": fmtDowntime(row.cp_hh, row.cp_mm),
      "Machine Trouble": fmtDowntime(row.mt_hh, row.mt_mm),
      "Trimmings": num(row.trimmings),
      "Rejects": num(row.rejects),
      "Sweepings": num(row.sweepings),
      "Trouble Remarks": row.trouble_remarks || "",
      "Additional Remarks": row.additional_remarks || "",
      "Submitted By": row.submitted_by || "",
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Bihon Overview");
    XLSX.writeFile(wb, `Bihon_Overview_${dateFrom || "all"}_to_${dateTo || "all"}.xlsx`);
  };

  return (
    <Page>
      <div className="p-6 space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Bihon Overview Dashboard</h1>
          <p className="text-default-500">Production overview records from <span className="font-medium">bh_overview</span>, with summary charts.</p>
        </header>

        <div className="flex gap-4 flex-wrap items-end bg-gray-50 p-4 rounded-lg border border-gray-200 shadow-sm">
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Date From</Label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border p-2 rounded bg-white h-[40px] text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Date To</Label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border p-2 rounded bg-white h-[40px] text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Shift</Label>
            <select value={selectedShift} onChange={(e) => setSelectedShift(e.target.value)} className="border p-2 rounded bg-white h-[40px] min-w-[140px] text-sm outline-none">
              <option value="">All shifts</option>
              <option value="day">Day Shift</option>
              <option value="night">Night Shift</option>
            </select>
          </div>
          <button type="button" onClick={() => { setDateFrom(""); setDateTo(""); setSelectedShift(""); }} className="bg-white hover:bg-gray-100 text-gray-700 px-4 py-2 rounded h-[40px] text-sm font-medium border border-gray-300 transition-all">Clear Filters</button>
          <button type="button" onClick={exportToExcel} disabled={!hasData} className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white px-5 py-2 rounded h-[40px] text-sm font-semibold transition-all">Export Excel</button>
        </div>

        {loading ? (
          <div className="p-16 text-center border rounded-xl bg-white text-gray-400">Loading bihon overview data...</div>
        ) : !hasData ? (
          <div className="p-16 text-center border rounded-xl bg-white text-gray-400">No bihon overview records found for the selected filters.</div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
              <div className="p-4 bg-blue-50/60 border border-blue-100 rounded-xl"><p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Local Output</p><p className="text-2xl font-bold text-blue-950 mt-1">{totals.localOutput.toLocaleString()} <span className="text-sm font-normal text-blue-700">kg</span></p></div>
              <div className="p-4 bg-green-50/60 border border-green-100 rounded-xl"><p className="text-xs font-semibold text-green-700 uppercase tracking-wider">Export Output</p><p className="text-2xl font-bold text-green-950 mt-1">{totals.exportOutput.toLocaleString()} <span className="text-sm font-normal text-green-700">kg</span></p></div>
              <div className="p-4 bg-amber-50/60 border border-amber-100 rounded-xl"><p className="text-xs font-semibold text-amber-700 uppercase tracking-wider">Cornstarch Used</p><p className="text-2xl font-bold text-amber-950 mt-1">{totals.cornstarch.toLocaleString()} <span className="text-sm font-normal text-amber-700">kg</span></p></div>
              <div className="p-4 bg-red-50/60 border border-red-100 rounded-xl"><p className="text-xs font-semibold text-red-700 uppercase tracking-wider">Total Waste</p><p className="text-2xl font-bold text-red-950 mt-1">{(totals.trimmings + totals.rejects + totals.sweepings).toLocaleString()} <span className="text-sm font-normal text-red-700">kg</span></p></div>
              <div className="p-4 bg-purple-50/60 border border-purple-100 rounded-xl"><p className="text-xs font-semibold text-purple-700 uppercase tracking-wider">Total Downtime</p><p className="text-2xl font-bold text-purple-950 mt-1">{totals.downtime.toLocaleString()} <span className="text-sm font-normal text-purple-700">min</span></p></div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Output Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Local and export output by production date/shift.</p>
                <Bar data={{ labels, datasets: [ { label: "Local Output (kg)", data: trendData.map((d) => d.localOutput), backgroundColor: "#2563eb" }, { label: "Export Output (kg)", data: trendData.map((d) => d.exportOutput), backgroundColor: "#16a34a" } ] }} options={{ responsive: true, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Materials Used Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Cornstarch and reworks used by production date/shift.</p>
                <Line data={{ labels, datasets: [ { label: "Cornstarch (kg)", data: trendData.map((d) => d.cornstarch), borderColor: "#f59e0b", backgroundColor: "#f59e0b", tension: 0.3 }, { label: "Reworks (kg)", data: trendData.map((d) => d.reworks), borderColor: "#8b5cf6", backgroundColor: "#8b5cf6", tension: 0.3 } ] }} options={{ responsive: true, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Waste Breakdown</h2>
                <p className="text-sm text-gray-500 mb-4">Total trimmings, rejects, and sweepings for the selected filter.</p>
                <div className="max-w-[360px] mx-auto">
                  <Doughnut data={{ labels: wasteData.map((d) => d.name), datasets: [{ data: wasteData.map((d) => d.value), backgroundColor: ["#f59e0b", "#ef4444", "#6b7280"] }] }} options={{ plugins: { legend: { position: "bottom" } } }} />
                </div>
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Downtime Breakdown</h2>
                <p className="text-sm text-gray-500 mb-4">Total downtime minutes by cause for the selected filter.</p>
                <Bar data={{ labels: downtimeData.map((d) => d.name), datasets: [{ label: "Downtime (min)", data: downtimeData.map((d) => d.value), backgroundColor: "#ef4444" }] }} options={{ indexAxis: "y" as const, responsive: true, plugins: { legend: { position: "bottom" } } }} />
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className={`${chartCard} xl:col-span-1`}>
                <h2 className="text-lg font-semibold mb-1">Material Usage</h2>
                <p className="text-sm text-gray-500 mb-4">Cornstarch vs reworks used.</p>
                <div className="max-w-[320px] mx-auto">
                  <Doughnut data={{ labels: materialData.map((d) => d.name), datasets: [{ data: materialData.map((d) => d.value), backgroundColor: ["#f59e0b", "#8b5cf6"] }] }} options={{ plugins: { legend: { position: "bottom" } } }} />
                </div>
              </div>

              <div className={`${chartCard} xl:col-span-2`}>
                <h2 className="text-lg font-semibold mb-1">Waste Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Total waste (trimmings + rejects + sweepings) by date/shift.</p>
                <Line data={{ labels, datasets: [{ label: "Total Waste (kg)", data: trendData.map((d) => d.waste), borderColor: "#ef4444", backgroundColor: "#ef4444", tension: 0.3 }] }} options={{ responsive: true, plugins: { legend: { position: "bottom" } } }} />
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Lines Running Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Number of lines running by production date/shift.</p>
                <Line data={{ labels, datasets: [{ label: "Lines Running (count)", data: trendData.map((d) => d.linesRunning), borderColor: "#0f766e", backgroundColor: "#0f766e", tension: 0.3 }] }} options={{ responsive: true, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Line Availability</h2>
                <p className="text-sm text-gray-500 mb-4">How often each line was running across the selected records.</p>
                <Bar data={{ labels: lineAvailability.map((d) => d.name), datasets: [{ label: "Runs (records)", data: lineAvailability.map((d) => d.value), backgroundColor: "#0f766e" }] }} options={{ indexAxis: "y" as const, responsive: true, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: "bottom" } } }} />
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
            {!loading && hasData && <p className="text-xs text-gray-500">Showing {rows.length} record{rows.length === 1 ? "" : "s"}.</p>}
          </div>

          <div className="overflow-auto border rounded-xl shadow-sm bg-white">
            <table className="w-full text-sm border-collapse min-w-[1400px]">
              <thead>
                <tr className="bg-slate-800 text-white">
                  {['Date','Shift','Op Type','Lines','Cornstarch (kg)','Reworks (kg)','Local Output (kg)','Export Output (kg)','Inverting Plate','Changing Plate','Machine Trouble','Trimmings','Rejects','Sweepings','Trouble Remarks','Additional Remarks','Submitted By'].map((h) => (
                    <th key={h} className={`py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest ${h.includes('(kg)')||h==='Trimmings'||h==='Rejects'||h==='Sweepings' ? 'text-right' : 'text-left'}`}>{h}</th>
                  ))}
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
