"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BreakEvenChart } from "@/components/BreakEvenChart";
import { CostBreakdownTable } from "@/components/CostBreakdownTable";
import { ElasticityChart } from "@/components/ElasticityChart";
import { RecommendationSummary } from "@/components/RecommendationSummary";
import { WorkloadForm } from "@/components/WorkloadForm";
import { runEstimation } from "@/lib/estimator";
import { DEFAULT_WORKLOAD_INPUT } from "@/lib/presets";
import type { ScenarioInput } from "@/lib/types";

export function AdvisorWorkspace() {
  const router = useRouter();
  const [input, setInput] = useState<ScenarioInput>(() => ({
    ...DEFAULT_WORKLOAD_INPUT,
    hourlyRps: [...DEFAULT_WORKLOAD_INPUT.hourlyRps],
  }));
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{
    type: "success" | "error";
    message: string;
    url?: string;
  } | null>(null);

  const result = useMemo(() => runEstimation(input), [input]);

  async function handleSaveScenario() {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const response = await fetch("/api/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const payload = (await response.json()) as {
        id?: string;
        url?: string;
        error?: string;
        details?: string[];
      };

      if (!response.ok) {
        setSaveStatus({
          type: "error",
          message:
            payload.details?.join(" ") ||
            payload.error ||
            "Could not save scenario.",
        });
        return;
      }

      if (payload.url) {
        setSaveStatus({
          type: "success",
          message: "Scenario saved! Opening shareable report...",
          url: payload.url,
        });
        router.push(payload.url);
      }
    } catch {
      setSaveStatus({
        type: "error",
        message: "Network error while saving scenario.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Page Hero */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
            Interactive Cloud Cost & Architecture Advisor
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            CloudWise
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Compare On-Demand IaaS, Reserved IaaS, PaaS, SaaS, and On-Premise with
            24-hour elasticity simulation and 36-month break-even analysis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handlePrint}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Print / Export PDF
          </button>
          <button
            type="button"
            onClick={handleSaveScenario}
            disabled={isSaving}
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isSaving ? "Saving..." : "Save & Share"}
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[380px_1fr] xl:grid-cols-[410px_1fr] print:block">
        <div className="lg:sticky lg:top-20 print:hidden">
          <WorkloadForm
            value={input}
            onChange={(next) => {
              setInput(next);
              if (saveStatus?.type === "error") setSaveStatus(null);
            }}
            onSaveScenario={handleSaveScenario}
            isSaving={isSaving}
            saveStatus={saveStatus}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <RecommendationSummary result={result} title={input.title} />
          <CostBreakdownTable costComparison={result.costComparison} />
          <ElasticityChart elasticity={result.elasticity} />
          <BreakEvenChart
            breakEven={result.breakEven}
            mixedFleet={result.mixedFleet}
          />
        </div>
      </div>
    </div>
  );
}
