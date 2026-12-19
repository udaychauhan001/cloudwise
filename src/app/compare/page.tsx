import { Suspense } from "react";
import { CompareWorkspace } from "@/components/CompareWorkspace";

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-5">
        <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
          Side-by-Side Analysis
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          Compare Saved Scenarios
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Select any two saved scenarios to compare recommendations, monthly costs, elasticity waste, and break-even timelines.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
            Loading comparison tool...
          </div>
        }
      >
        <CompareWorkspace />
      </Suspense>
    </div>
  );
}
