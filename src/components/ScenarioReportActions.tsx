"use client";

import Link from "next/link";
import { useState } from "react";

interface ScenarioReportActionsProps {
  scenarioId: string;
}

export function ScenarioReportActions({
  scenarioId,
}: ScenarioReportActionsProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <button
        type="button"
        onClick={handleCopyLink}
        className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
      >
        {copied ? "Link copied!" : "Copy Share Link"}
      </button>
      <Link
        href={`/compare?a=${encodeURIComponent(scenarioId)}`}
        className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100"
      >
        Compare Scenario
      </Link>
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
      >
        Print / PDF
      </button>
      <Link
        href="/"
        className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
      >
        New Estimate
      </Link>
    </div>
  );
}
