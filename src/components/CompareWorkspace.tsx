"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactINR, formatINR, formatPct } from "@/lib/format";
import type { SavedScenario } from "@/lib/types";

export function CompareWorkspace() {
  const searchParams = useSearchParams();
  const initialA = searchParams.get("a") ?? "";
  const initialB = searchParams.get("b") ?? "";

  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedA, setSelectedA] = useState(initialA);
  const [selectedB, setSelectedB] = useState(initialB);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/scenarios?limit=50");
        const payload = (await res.json()) as {
          scenarios?: SavedScenario[];
          error?: string;
        };
        if (!res.ok) {
          if (active) setError(payload.error || "Could not load saved scenarios.");
          return;
        }
        const list = payload.scenarios ?? [];
        if (active) {
          setScenarios(list);
          setSelectedA((prev) =>
            prev && list.some((s) => s.id === prev) ? prev : (list[0]?.id ?? "")
          );
          setSelectedB((prev) =>
            prev && list.some((s) => s.id === prev)
              ? prev
              : (list[1]?.id ?? list[0]?.id ?? "")
          );
        }
      } catch {
        if (active) setError("Network error while loading saved scenarios.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const scenarioA = useMemo(
    () => scenarios.find((s) => s.id === selectedA) ?? null,
    [scenarios, selectedA]
  );
  const scenarioB = useMemo(
    () => scenarios.find((s) => s.id === selectedB) ?? null,
    [scenarios, selectedB]
  );

  const comparisonChartData = useMemo(() => {
    if (!scenarioA || !scenarioB) return [];
    const bMap = new Map(
      scenarioB.result.costComparison.options.map((o) => [o.id, o.total])
    );
    return scenarioA.result.costComparison.options.map((opt) => ({
      name: opt.label.replace(" (Managed)", "").replace(" (Per-User)", ""),
      [scenarioA.title]: opt.total,
      [scenarioB.title]: bMap.get(opt.id) ?? 0,
    }));
  }, [scenarioA, scenarioB]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Loading saved scenarios...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        <h2 className="text-base font-semibold">Saved Scenarios Unavailable</h2>
        <p className="mt-1">{error}</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
        >
          Go to Advisor
        </Link>
      </div>
    );
  }

  if (scenarios.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No saved scenarios yet
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Save two scenarios from the Advisor to compare them side by side.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Open Advisor
        </Link>
      </div>
    );
  }

  const labelA =
    scenarioA?.title === scenarioB?.title
      ? `${scenarioA?.title ?? "A"} (A)`
      : (scenarioA?.title ?? "Scenario A");
  const labelB =
    scenarioA?.title === scenarioB?.title
      ? `${scenarioB?.title ?? "B"} (B)`
      : (scenarioB?.title ?? "Scenario B");

  const deltaChartData =
    scenarioA && scenarioB
      ? comparisonChartData.map((row) => ({
          name: row.name,
          A: Number(row[scenarioA.title] ?? 0),
          B: Number(row[scenarioB.title] ?? 0),
        }))
      : [];

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="compare-scenario-a"
            className="text-xs font-semibold uppercase tracking-wide text-blue-700"
          >
            Scenario A
          </label>
          <select
            id="compare-scenario-a"
            value={selectedA}
            onChange={(e) => setSelectedA(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.id})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="compare-scenario-b"
            className="text-xs font-semibold uppercase tracking-wide text-indigo-700"
          >
            Scenario B
          </label>
          <select
            id="compare-scenario-b"
            value={selectedB}
            onChange={(e) => setSelectedB(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600"
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.id})
              </option>
            ))}
          </select>
        </div>
      </div>

      {scenarioA && scenarioB && (
        <>
          {/* Recommendation Side-by-Side */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { tag: "A", accent: "border-blue-200 bg-blue-50/40", item: scenarioA },
              { tag: "B", accent: "border-indigo-200 bg-indigo-50/40", item: scenarioB },
            ].map(({ tag, accent, item }) => (
              <section
                key={tag}
                className={`rounded-2xl border p-5 ${accent}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Scenario {tag}
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-950">
                      {item.title}
                    </h2>
                  </div>
                  <Link
                    href={`/scenario/${item.id}`}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Open →
                  </Link>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow-xs">
                    {item.result.recommendation.serviceModel}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow-xs">
                    {item.result.recommendation.deploymentModel} Cloud
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 shadow-xs">
                    Best: {formatINR(item.result.costComparison.cheapestOverall.total)}/mo
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-white/80 p-2.5">
                    <dt className="text-slate-500">Users / Peak RPS</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {item.input.users} / {item.result.elasticity.peakRps}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-white/80 p-2.5">
                    <dt className="text-slate-500">SLA Breaches</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {item.result.elasticity.slaBreachHours}h / 24h
                    </dd>
                  </div>
                  <div className="rounded-lg bg-white/80 p-2.5">
                    <dt className="text-slate-500">Over-Prov. Waste</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {formatPct(item.result.elasticity.overProvisioningWastePct)}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-white/80 p-2.5">
                    <dt className="text-slate-500">Break-Even</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {item.result.breakEven.breakEvenMonth
                        ? `Month ${item.result.breakEven.breakEvenMonth}`
                        : "Cloud wins"}
                    </dd>
                  </div>
                </dl>
              </section>
            ))}
          </div>

          {/* Grouped Bar Chart */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              30-Day Monthly Cost Comparison
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Total monthly cost (compute + storage + transfer) for each architecture option.
            </p>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={deltaChartData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#475569", fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatCompactINR(v)}
                    tick={{ fill: "#475569", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value) => formatINR(Number(value))}
                    contentStyle={{
                      borderRadius: "0.75rem",
                      borderColor: "#e2e8f0",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="A" name={labelA} fill="#2563eb" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="B" name={labelB} fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Detailed Delta Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Side-by-Side Cost Delta Table
            </h2>
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3">Option</th>
                    <th scope="col" className="px-4 py-3 text-right">{labelA}</th>
                    <th scope="col" className="px-4 py-3 text-right">{labelB}</th>
                    <th scope="col" className="px-4 py-3 text-right">Delta (B − A)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {deltaChartData.map((row) => {
                    const diff = row.B - row.A;
                    return (
                      <tr key={row.name}>
                        <th scope="row" className="px-4 py-3 font-medium text-slate-900">
                          {row.name}
                        </th>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatINR(row.A)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatINR(row.B)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                            diff > 0
                              ? "text-rose-600"
                              : diff < 0
                                ? "text-emerald-700"
                                : "text-slate-500"
                          }`}
                        >
                          {diff > 0 ? `+${formatINR(diff)}` : formatINR(diff)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
