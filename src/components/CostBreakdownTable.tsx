"use client";

import { useId } from "react";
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
import { formatCompactINR, formatINR } from "@/lib/format";
import type { CostComparisonResult } from "@/lib/types";

interface CostBreakdownTableProps {
  costComparison: CostComparisonResult;
}

export function CostBreakdownTable({ costComparison }: CostBreakdownTableProps) {
  const captionId = useId();
  const cheapestOverallId = costComparison.cheapestOverall.id;
  const cheapestCloudId = costComparison.cheapestCloud.id;

  const chartData = costComparison.options.map((opt) => ({
    name: opt.label.replace(" (Managed)", "").replace(" (Per-User)", ""),
    Compute: opt.compute,
    Storage: opt.storage,
    Transfer: opt.transfer,
    total: opt.total,
  }));

  return (
    <section
      aria-labelledby={captionId}
      className="break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id={captionId}
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            30-Day Cost Comparison ({costComparison.monthHours}h)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Separated compute, storage ({costComparison.storageGb} GB), and outbound transfer ({costComparison.transferOutGb} GB).
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
          Lowest: <span className="font-semibold">{costComparison.cheapestOverall.label}</span>{" "}
          ({formatINR(costComparison.cheapestOverall.total)})
        </div>
      </div>

      {/* Stacked Cost Composition Chart */}
      <div className="mb-5 h-60 w-full print:h-52">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={chartData}
            margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: "#475569", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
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
            <Bar dataKey="Compute" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
            <Bar dataKey="Storage" stackId="a" fill="#0d9488" />
            <Bar dataKey="Transfer" stackId="a" fill="#f59e0b" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Accessible Responsive Table */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="cw-table-wrapper rounded-xl border border-slate-200"
      >
        <table className="cw-cost-table w-full text-left text-sm">
          <caption className="sr-only">
            30-day cost breakdown across On-Demand IaaS, Reserved IaaS, PaaS, SaaS, and On-Premise
          </caption>
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-3">
                Option
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Compute
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Storage
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Transfer
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                30-Day Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {costComparison.options.map((option) => {
              const isOverallWinner = option.id === cheapestOverallId;
              const isCloudWinner =
                option.id === cheapestCloudId && !isOverallWinner;

              return (
                <tr
                  key={option.id}
                  className={
                    isOverallWinner
                      ? "bg-emerald-50/60"
                      : "hover:bg-slate-50/70"
                  }
                >
                  <th
                    scope="row"
                    className="whitespace-nowrap px-4 py-3 font-medium text-slate-900"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{option.label}</span>
                      {isOverallWinner && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Best
                        </span>
                      )}
                      {isCloudWinner && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                          Best Cloud
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 whitespace-normal text-[11px] font-normal text-slate-500">
                      {option.instanceSummary}
                    </p>
                  </th>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                    {formatINR(option.compute)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                    {option.storage > 0 ? formatINR(option.storage) : "Bundled"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                    {option.transfer > 0 ? formatINR(option.transfer) : "Bundled"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-slate-950 tabular-nums">
                    {formatINR(option.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
