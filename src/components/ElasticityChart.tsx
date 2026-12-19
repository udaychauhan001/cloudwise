"use client";

import { useId } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CLOUDWISE_CONFIG } from "@/config/cloudwise.config";
import { formatINR, formatPct } from "@/lib/format";
import type { ElasticitySimulationResult } from "@/lib/types";

interface ElasticityChartProps {
  elasticity: ElasticitySimulationResult;
}

export function ElasticityChart({ elasticity }: ElasticityChartProps) {
  const headingId = useId();
  const vmLabel = CLOUDWISE_CONFIG.iaas.vms[elasticity.vmTier].label;

  const data = elasticity.hours.map((point) => ({
    ...point,
    fixedPeakInstances: elasticity.peakInstances,
    breachMarker: point.slaBreach ? point.neededInstances : null,
  }));

  const breachHours = elasticity.hours.filter((h) => h.slaBreach);

  return (
    <section
      aria-labelledby={headingId}
      className="break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id={headingId}
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            24-Hour Elasticity Simulation ({vmLabel})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Target utilization {Math.round(elasticity.targetUtilization * 100)}%, min {elasticity.minInstances} instance, {elasticity.scaleUpDelayHours}h scale-up delay.
          </p>
        </div>
        {elasticity.slaBreachHours > 0 ? (
          <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
            {elasticity.slaBreachHours} SLA breach hour
            {elasticity.slaBreachHours > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            0 SLA breach hours
          </span>
        )}
      </div>

      {/* KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">SLA Breach Hours</p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              elasticity.slaBreachHours > 0 ? "text-rose-600" : "text-emerald-700"
            }`}
          >
            {elasticity.slaBreachHours}h / 24h
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Over-Provisioning Waste
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatPct(elasticity.overProvisioningWastePct)}
          </p>
          <p className="text-[10px] text-slate-500">
            vs {formatPct(elasticity.fixedPeakWastePct)} fixed peak
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">Saved vs Fixed Peak</p>
          <p className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
            {formatINR(elasticity.savingsVsFixedPeak30d)}
          </p>
          <p className="text-[10px] text-slate-500">
            {formatPct(elasticity.savingsVsFixedPeakPct)} / mo ({formatINR(elasticity.savingsVsFixedPeak24h)}/day)
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">Fleet Size</p>
          <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {elasticity.minRunningInstances}–{elasticity.peakInstances} VMs
          </p>
          <p className="text-[10px] text-slate-500">
            avg {elasticity.avgRunningInstances} running
          </p>
        </div>
      </div>

      {/* 24-Hour Instance Scaling Chart */}
      <div className="h-72 w-full print:h-56">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart
            data={data}
            margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "#475569", fontSize: 10 }}
              tickLine={false}
              interval={2}
              axisLine={{ stroke: "#cbd5e1" }}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: "#475569", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={40}
              label={{
                value: "Instances",
                angle: -90,
                position: "insideLeft",
                style: { fill: "#64748b", fontSize: 11 },
              }}
            />
            <Tooltip
              contentStyle={{
                borderRadius: "0.75rem",
                borderColor: "#e2e8f0",
                fontSize: "12px",
              }}
              formatter={(value, name) => {
                if (name === "breachMarker") return [String(value), "Breach Target"];
                if (name === "fixedPeakInstances") return [String(value), "Fixed Peak"];
                if (name === "runningInstances") return [String(value), "Running (Delayed)"];
                if (name === "neededInstances") return [String(value), "Needed (Ideal)"];
                return [String(value), String(name)];
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />

            {breachHours.map((bh) => (
              <ReferenceArea
                key={bh.hour}
                x1={bh.label}
                x2={bh.label}
                fill="#ffe4e6"
                fillOpacity={0.75}
                strokeOpacity={0}
              />
            ))}

            <Area
              type="stepAfter"
              dataKey="runningInstances"
              name="Running (Delayed)"
              stroke="#2563eb"
              fill="#dbeafe"
              fillOpacity={0.65}
              strokeWidth={2}
            />
            <Line
              type="stepAfter"
              dataKey="neededInstances"
              name="Needed (Ideal)"
              stroke="#0d9488"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="fixedPeakInstances"
              name="Fixed Peak"
              stroke="#64748b"
              strokeDasharray="6 4"
              strokeWidth={2}
              dot={false}
            />
            <Scatter
              dataKey="breachMarker"
              name="SLA Breach"
              fill="#e11d48"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {breachHours.length > 0 && (
        <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50/70 p-3 text-xs text-rose-900">
          <span className="font-semibold">SLA breach windows:</span>{" "}
          {breachHours
            .map(
              (bh) =>
                `${bh.label} (${bh.runningInstances}/${bh.neededInstances} VMs, +${Math.round(bh.unservedRps)} req/s over target)`
            )
            .join(" · ")}
        </div>
      )}
    </section>
  );
}
