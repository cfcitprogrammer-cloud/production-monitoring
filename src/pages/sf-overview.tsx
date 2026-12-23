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

type SFOverviewRow = {
  id?: number;
  created_at?: string;
  uid?: string | null;
  prod_date: string;
  shift: string | null;
  op_type: string | null;
  machine_trouble: number | null;
  trouble_remarks: string | null;
  fryers_running: string | null;
  additional_remarks: string | null;
  is_new_building: boolean | null;
  total_batches: number | null;
  submitted_by: string | null;
};

const num = (value: number | null | undefined) => Number(value) || 0;
const fmt = (value: number | null | undefined) => (value === null || value === undefined ? "-" : Number(value).toLocaleString());
const fmtShift = (shift: string | null | undefined) => {
  if (!shift) return "-";
  const s = shift.toLowerCase();
  if (s === "day") return "Day";
  if (s === "night") return "Night";
  if (s === "regular") return "Regular";
  return shift;
};
const fmtBuilding = (v: boolean | null | undefined) => {
  if (v === true) return "New Building";
  if (v === false) return "Old Building";
  return "-";
};

const ALL_FRYERS = ["Fryer 1", "Fryer 2", "Fryer 3", "Fryer 4"];

function parseFryers(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
  } catch {
    // fall through
  }
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

const chartCard = "p-4 bg-white border rounded-xl shadow-sm";

export default function SnackfoodOverviewPage() {
  const [rows, setRows] = useState<SFOverviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedShift, setSelectedShift] = useState<string>("");
  const [building, setBuilding] = useState<string>("");

  useEffect(() => {
    const fetchOverview = async () => {
      setLoading(true);
      try {
        let query = supabase
          .from("sf_overview")
          .select("id, created_at, uid, prod_date, shift, op_type, machine_trouble, trouble_remarks, fryers_running, additional_remarks, is_new_building, total_batches, submitted_by")
          .order("prod_date", { ascending: false })
          .order("created_at", { ascending: false });
        if (dateFrom) query = query.gte("prod_date", dateFrom);
        if (dateTo) query = query.lte("prod_date", dateTo);
        if (selectedShift) query = query.eq("shift", selectedShift);
        if (building === "new") query = query.eq("is_new_building", true);
        if (building === "old") query = query.or("is_new_building.is.null,is_new_building.eq.false");
        const { data, error } = await query;
        if (error) { console.error("Error fetching sf_overview:", error.message); setRows([]); return; }
        setRows((data as SFOverviewRow[]) || []);
      } catch (err) { console.error("Unexpected error fetching sf_overview:", err); setRows([]); }
      finally { setLoading(false); }
    };
    fetchOverview();
  }, [dateFrom, dateTo, selectedShift, building]);

  const totals = useMemo(() => rows.reduce((acc, row) => {
    acc.machineTrouble += num(row.machine_trouble);
    acc.totalBatches += num(row.total_batches);
    acc.records += 1;
    acc.fryers += parseFryers(row.fryers_running).length;
    if (row.is_new_building === true) acc.newBuilding += 1;
    else acc.oldBuilding += 1;
    return acc;
  }, { machineTrouble: 0, totalBatches: 0, records: 0, fryers: 0, newBuilding: 0, oldBuilding: 0 }), [rows]);

  const avgFryersRunning = useMemo(() => (rows.length === 0 ? 0 : totals.fryers / rows.length), [rows.length, totals.fryers]);

  const trendData = useMemo(() => {
    const byKey = new Map<string, { label: string; prod_date: string; shift: string; machineTrouble: number; totalBatches: number; fryerCount: number }>();
    for (const row of rows) {
      const date = row.prod_date || "Unknown";
      const shift = (row.shift || "").toLowerCase();
      const key = `${date}__${shift}`;
      const existing = byKey.get(key) || { label: `${date} (${fmtShift(shift)})`, prod_date: date, shift, machineTrouble: 0, totalBatches: 0, fryerCount: 0 };
      existing.machineTrouble += num(row.machine_trouble);
      existing.totalBatches += num(row.total_batches);
      existing.fryerCount = Math.max(existing.fryerCount, parseFryers(row.fryers_running).length);
      byKey.set(key, existing);
    }
    return Array.from(byKey.values()).sort((a, b) => { const d = a.prod_date.localeCompare(b.prod_date); return d !== 0 ? d : a.shift.localeCompare(b.shift); });
  }, [rows]);

  const buildingData = useMemo(() => [
    { name: "New Building", value: totals.newBuilding },
    { name: "Old/Unspecified", value: totals.oldBuilding },
  ], [totals]);

  const fryerAvailability = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of ALL_FRYERS) counts.set(f, 0);
    for (const row of rows) {
      const fryers = parseFryers(row.fryers_running);
      for (const f of fryers) {
        const normalized = ALL_FRYERS.find((a) => a.toLowerCase() === f.toLowerCase()) || f;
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
      "Building": fmtBuilding(row.is_new_building),
      "Total Batches": num(row.total_batches),
      "Machine Trouble": num(row.machine_trouble),
      "Fryers Running": parseFryers(row.fryers_running).join(", ") || row.fryers_running || "",
      "Trouble Remarks": row.trouble_remarks || "",
      "Additional Remarks": row.additional_remarks || "",
      "Submitted By": row.submitted_by || "",
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Snackfood Overview");
    XLSX.writeFile(wb, `Snackfood_Overview_${dateFrom || "all"}_to_${dateTo || "all"}.xlsx`);
  };

  return (
    <Page>
      <div className="p-6 space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Snackfood Overview Dashboard</h1>
          <p className="text-default-500">Production overview records from <span className="font-medium">sf_overview</span>, with summary charts.</p>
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
              <option value="regular">Regular</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Building</Label>
            <select value={building} onChange={(e) => setBuilding(e.target.value)} className="border p-2 rounded bg-white h-[40px] min-w-[160px] text-sm outline-none">
              <option value="">All buildings</option>
              <option value="old">Old Building</option>
              <option value="new">New Building</option>
            </select>
          </div>
          <button type="button" onClick={() => { setDateFrom(""); setDateTo(""); setSelectedShift(""); setBuilding(""); }} className="bg-white hover:bg-gray-100 text-gray-700 px-4 py-2 rounded h-[40px] text-sm font-medium border border-gray-300 transition-all">Clear Filters</button>
          <button type="button" onClick={exportToExcel} disabled={!hasData} className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white px-5 py-2 rounded h-[40px] text-sm font-semibold transition-all">Export Excel</button>
        </div>

        {loading ? (
          <div className="p-16 text-center border rounded-xl bg-white text-gray-400">Loading snackfood overview data...</div>
        ) : !hasData ? (
          <div className="p-16 text-center border rounded-xl bg-white text-gray-400">No snackfood overview records found for the selected filters.</div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="p-4 bg-blue-50/60 border border-blue-100 rounded-xl"><p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Total Batches</p><p className="text-2xl font-bold text-blue-950 mt-1">{totals.totalBatches.toLocaleString()}</p></div>
              <div className="p-4 bg-red-50/60 border border-red-100 rounded-xl"><p className="text-xs font-semibold text-red-700 uppercase tracking-wider">Machine Trouble</p><p className="text-2xl font-bold text-red-950 mt-1">{totals.machineTrouble.toLocaleString()}</p></div>
              <div className="p-4 bg-green-50/60 border border-green-100 rounded-xl"><p className="text-xs font-semibold text-green-700 uppercase tracking-wider">Avg Fryers Running</p><p className="text-2xl font-bold text-green-950 mt-1">{avgFryersRunning.toLocaleString(undefined, { maximumFractionDigits: 1 })} <span className="text-sm font-normal text-green-700">per record</span></p></div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl"><p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Records</p><p className="text-2xl font-bold text-slate-950 mt-1">{totals.records.toLocaleString()}</p></div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Batches / Fryers Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Total batches and fryers running count by production date/shift.</p>
                <Bar data={{ labels, datasets: [ { label: "Total Batches", data: trendData.map((d) => d.totalBatches), backgroundColor: "#2563eb" }, { label: "Fryers Running (count)", data: trendData.map((d) => d.fryerCount), backgroundColor: "#16a34a" } ] }} options={{ responsive: true, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Machine Trouble Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Machine trouble values by production date/shift.</p>
                <Line data={{ labels, datasets: [{ label: "Machine Trouble", data: trendData.map((d) => d.machineTrouble), borderColor: "#ef4444", backgroundColor: "#ef4444", tension: 0.3 }] }} options={{ responsive: true, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Building Split</h2>
                <p className="text-sm text-gray-500 mb-4">Records by building for the selected filter.</p>
                <div className="max-w-[320px] mx-auto">
                  <Doughnut data={{ labels: buildingData.map((d) => d.name), datasets: [{ data: buildingData.map((d) => d.value), backgroundColor: ["#2563eb", "#9ca3af"] }] }} options={{ plugins: { legend: { position: "bottom" } } }} />
                </div>
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Fryers Running Trend</h2>
                <p className="text-sm text-gray-500 mb-4">Number of fryers running by production date/shift.</p>
                <Line data={{ labels, datasets: [{ label: "Fryers Running (count)", data: trendData.map((d) => d.fryerCount), borderColor: "#0f766e", backgroundColor: "#0f766e", tension: 0.3 }] }} options={{ responsive: true, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Fryer Availability</h2>
                <p className="text-sm text-gray-500 mb-4">How often each fryer was running across the selected records.</p>
                <Bar data={{ labels: fryerAvailability.map((d) => d.name), datasets: [{ label: "Runs (records)", data: fryerAvailability.map((d) => d.value), backgroundColor: "#0f766e" }] }} options={{ indexAxis: "y" as const, responsive: true, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: "bottom" } } }} />
              </div>

              <div className={chartCard}>
                <h2 className="text-lg font-semibold mb-1">Notes</h2>
                <p className="text-sm text-gray-500 mb-4">Quick context from the selected records.</p>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4 border-b pb-2"><span className="text-gray-500">Date range</span><span className="font-medium text-gray-800">{dateFrom || "Any"} to {dateTo || "Any"}</span></div>
                  <div className="flex justify-between gap-4 border-b pb-2"><span className="text-gray-500">Shift filter</span><span className="font-medium text-gray-800">{selectedShift ? fmtShift(selectedShift) : "All"}</span></div>
                  <div className="flex justify-between gap-4 border-b pb-2"><span className="text-gray-500">Building filter</span><span className="font-medium text-gray-800">{building === "new" ? "New Building" : building === "old" ? "Old Building" : "All"}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-gray-500">Records shown</span><span className="font-medium text-gray-800">{rows.length}</span></div>
                </div>
              </div>
            </div>
          </>
        )}

        <div className="space-y-3">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold">Overview Records</h2>
              <p className="text-sm text-gray-500">Detailed rows from <span className="font-medium">sf_overview</span>.</p>
            </div>
            {!loading && hasData && <p className="text-xs text-gray-500">Showing {rows.length} record{rows.length === 1 ? "" : "s"}.</p>}
          </div>

          <div className="overflow-auto border rounded-xl shadow-sm bg-white">
            <table className="w-full text-sm border-collapse min-w-[1200px]">
              <thead>
                <tr className="bg-slate-800 text-white">
                  {["Date","Shift","Op Type","Building","Total Batches","Machine Trouble","Fryers Running","Trouble Remarks","Additional Remarks","Submitted By"].map((h) => (
                    <th key={h} className={`py-3 px-3 border-x border-slate-700 font-bold uppercase text-[11px] tracking-widest ${h === "Total Batches" || h === "Machine Trouble" ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={10} className="p-16 text-center text-gray-400">Loading overview records...</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={10} className="p-16 text-center text-gray-400">No snackfood overview records found for the selected filters.</td></tr>
                ) : (
                  rows.map((row, index) => (
                    <tr key={row.id ?? `${row.prod_date}-${row.shift}-${index}`} className="border-b hover:bg-blue-50/40 transition-colors align-top">
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{row.prod_date || "-"}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{fmtShift(row.shift)}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{row.op_type || "-"}</td>
                      <td className="p-3 border-x text-gray-700 whitespace-nowrap">{fmtBuilding(row.is_new_building)}</td>
                      <td className="p-3 border-x text-right font-medium text-slate-800">{fmt(row.total_batches)}</td>
                      <td className="p-3 border-x text-right font-medium text-slate-800">{fmt(row.machine_trouble)}</td>
                      <td className="p-3 border-x text-gray-700 min-w-[180px]">{parseFryers(row.fryers_running).join(", ") || row.fryers_running || "-"}</td>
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
