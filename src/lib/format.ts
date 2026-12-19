const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactInrFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 1,
});

export function formatINR(value: number, decimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  return decimals
    ? inrPreciseFormatter.format(safe)
    : inrWholeFormatter.format(safe);
}

export function formatCompactINR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? "-" : "";
  if (abs >= 1_00_00_000) {
    return `${sign}₹${compactInrFormatter.format(abs / 1_00_00_000)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${compactInrFormatter.format(abs / 1_00_000)}L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${compactInrFormatter.format(abs / 1_000)}k`;
  }
  return formatINR(safe);
}

export function formatNumber(value: number, maxFractionDigits = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: maxFractionDigits,
  }).format(safe);
}

export function formatPct(value: number, digits = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(digits)}%`;
}
