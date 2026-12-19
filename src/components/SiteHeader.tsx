"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Advisor" },
  { href: "/compare", label: "Compare" },
  { href: "/how-we-decide", label: "How We Decide" },
];

function HeaderNav({ activePath }: { activePath: string | null }) {
  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {NAV_ITEMS.map((item) => {
        const isActive =
          activePath !== null &&
          (item.href === "/"
            ? activePath === "/"
            : activePath.startsWith(item.href));

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveHeaderNav() {
  const pathname = usePathname();
  return <HeaderNav activePath={pathname} />;
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-slate-900 transition-opacity hover:opacity-85"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-sm font-bold text-white shadow-sm shadow-blue-600/20">
            CW
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight text-slate-900">
              CloudWise
            </span>
            <span className="text-[10px] font-medium text-slate-500">
              ABES Hackathon · Problem 2
            </span>
          </span>
        </Link>

        <Suspense fallback={<HeaderNav activePath={null} />}>
          <ActiveHeaderNav />
        </Suspense>
      </div>
    </header>
  );
}
