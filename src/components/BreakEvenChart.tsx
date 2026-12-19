"use client";

import { useId } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactINR, formatINR, formatPct } from "@/lib/format";
import type { BreakEvenResult, MixedFleetOptimizationResult } from "@/lib/types";

interface BreakEvenChartProps {
  breakEven: BreakEvenResult;
  mixedFleet: MixedFleetOptimizationResult;
}

export function BreakEvenChart({ breakEven, mixedFleet }: BreakEvenChartProps) {
  const headingId = useId();

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
      {/* 36-Month Break-Even Chart */}
      <section
        aria-labelledby={headingId}
        className="break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-3"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2
              id={headingId}
              className="text-base font-semibold tracking-tight text-slate-900"
            >
              36-Month Break-Even Analysis
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {breakEven.summary}
            </p>
          </div>
          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              breakEven.breakEvenMonth !== null
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            {breakEven.breakEvenMonth !== null
              ? `Break-even: Month ${breakEven.breakEvenMonth}`
              : "Cloud wins all 36 months"}
          </span>
        </div>

        <div className="h-72 w-full print:h-56">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart
              data={breakEven.series}
              margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#475569", fontSize: 10 }}
                tickLine={false}
                interval={5}
                axisLine={{ stroke: "#cbd5e1" }}
              />
              <YAxis
                tickFormatter={(v: number) => formatCompactINR(v)}
                tick={{ fill: "#475569", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={66}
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

              {breakEven.breakEvenMonth !== null && (
                <ReferenceLine
                  x={`M${breakEven.breakEvenMonth}`}
                  stroke="#d97706"
                  strokeDasharray="4 4"
                  label={{
                    value: `Break-even M${breakEven.breakEvenMonth}`,
                    fill: "#b45309",
                    fontSize: 10,
                    position: "insideTopRight",
                  }}
                />
              )}

              <Line
                type="monotone"
                dataKey="onPremCumulative"
                name={`On-Premise (${breakEven.onPremUnits}u)`}
                stroke="#0f172a"
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="bestCloudCumulative"
                name={`Best Cloud (${breakEven.referenceCloudLabel})`}
                stroke="#059669"
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="onDemandIaasCumulative"
                name="On-Demand IaaS"
                stroke="#2563eb"
                strokeDasharray="5 4"
                strokeWidth={1.75}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="paasCumulative"
                name="PaaS"
                stroke="#7c3aed"
                strokeDasharray="3 3"
                strokeWidth={1.75}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <p className="mt-3 text-[11px] text-slate-500">
          Upfront On-Premise CapEx: {formatINR(breakEven.onPremUpfrontCapex)} +{" "}
          {formatINR(breakEven.onPremMonthlyOpex)}/mo OpEx. Monthly traffic growth assumption:{" "}
          {breakEven.growthMonthlyPercent}%.
        </p>
      </section>

      {/* Mixed Reserved + On-Demand Optimizer */}
      <section className="break-inside-avoid flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
        <div className="mb-3">
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Mixed Reserved + On-Demand Optimizer
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Optimal 720h Reserved baseline + burst On-Demand mix for lowest IaaS bill.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3">
            <p className="text-[11px] font-medium text-blue-800">Optimal Mix</p>
            <p className="mt-1 font-mono text-base font-bold text-blue-950 tabular-nums">
              {mixedFleet.optimalReservedInstances}R + {mixedFleet.maxOnDemandInstances}OD
            </p>
            <p className="text-[10px] text-blue-700">
              {formatPct(mixedFleet.reservedSharePct)} hours reserved
            </p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-medium text-emerald-800">Monthly Total</p>
            <p className="mt-1 font-mono text-base font-bold text-emerald-950 tabular-nums">
              {formatINR(mixedFleet.totalCostMonthly)}
            </p>
            <p className="text-[10px] text-emerald-700">
              {mixedFleet.savingsVsAllOnDemand >= 0
                ? `Saves ${formatINR(mixedFleet.savingsVsAllOnDemand)} vs all OD`
                : "Matches all OD"}
            </p>
          </div>
        </div>

        <div className="mt-3 flex justify-between text-[11px] text-slate-600">
          <span>
            vs All Reserved:{" "}
            <strong className="font-mono text-emerald-700">
              {formatINR(mixedFleet.savingsVsAllReserved)} saved
            </strong>
          </span>
          <span>
            Peak: <strong className="font-mono">{mixedFleet.peakInstances} VMs</strong>
          </span>
        </div>

        {/* Sweep Curve Bar Chart */}
        <div className="mt-4 h-44 w-full flex-1">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={mixedFleet.candidates}
              margin={{ top: 6, right: 8, left: 0, bottom: 2 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="reservedInstances"
                tickFormatter={(v: number) => `${v}R`}
                tick={{ fill: "#475569", fontSize: 10 }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => formatCompactINR(v)}
                tick={{ fill: "#475569", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={54}
              />
              <Tooltip
                formatter={(value) => formatINR(Number(value))}
                labelFormatter={(label) => `${label} Reserved Instance(s)`}
                contentStyle={{
                  borderRadius: "0.75rem",
                  borderColor: "#e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="totalCostMonthly" name="Monthly Total" radius={[5, 5, 0, 0]}>
                {mixedFleet.candidates.map((candidate) => (
                  <Cell
                    key={candidate.reservedInstances}
                    fill={
                      candidate.reservedInstances ===
                      mixedFleet.optimalReservedInstances
                        ? "#059669"
                        : "#94a3b8"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
