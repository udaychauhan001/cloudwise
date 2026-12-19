import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CloudWise — Cloud Cost & Architecture Advisor",
  description:
    "Interactive IaaS, PaaS, SaaS, and On-Premise cost advisor with 24-hour elasticity simulation and 36-month break-even analysis for ABES Cloud Hackathon 2026 Problem 2.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 print:mt-6">
          CloudWise · ABES Cloud Hackathon 2026 (Problem 2) · All pricing in INR (₹) from single-source config
        </footer>
      </body>
    </html>
  );
}
