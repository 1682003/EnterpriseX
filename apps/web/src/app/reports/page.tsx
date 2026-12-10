"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4401/api/v1";

type ReportData = Record<string, unknown>;

function display(value: unknown) {
  if (value === undefined || value === null) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function ReportsPage() {
  const [token, setToken] = useState("");
  const [reports, setReports] = useState<Record<string, ReportData>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const load = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError("");

    const endpoints = [
      ["Finance", "/finance/summary"],
      ["Inventory", "/inventory/summary"],
      ["Sales", "/sales/summary"]
    ] as const;

    try {
      const entries = await Promise.all(
        endpoints.map(async ([name, path]) => {
          const response = await fetch(API + path, {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store"
          });

          const result = await response.json().catch(() => ({}));

          if (!response.ok) {
            throw new Error(
              result?.error?.message ||
              `${name} report failed: HTTP ${response.status}`
            );
          }

          return [name, result.data || {}] as const;
        })
      );

      setReports(Object.fromEntries(entries));
      setLastUpdated(new Date().toLocaleString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reports.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setToken(sessionStorage.getItem("enterprisex_access_token") || "");
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!token) return;

    const timer = window.setTimeout(() => {
      void load();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [token, load]);

  const sections = [
    {
      name: "Finance",
      description: "Accounting and payment overview",
      fields: [
        "activeAccounts",
        "postedJournalEntries",
        "outstandingReceivables",
        "totalPaymentsReceived"
      ]
    },
    {
      name: "Inventory",
      description: "Stock and warehouse overview",
      fields: [
        "activeProducts",
        "activeWarehouses",
        "movementCount",
        "inboundQuantity"
      ]
    },
    {
      name: "Sales",
      description: "Sales order overview",
      fields: [
        "totalOrders",
        "draftOrders",
        "confirmedOrders",
        "orderValue"
      ]
    }
  ];

  if (!token && !loading) {
    return (
      <main className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Business Reports</h1>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
          Sign in through Procurement or Integrations to access organization reports.
        </p>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            EnterpriseX · Analytics
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Business Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Consolidated finance, inventory and sales metrics.
          </p>
        </div>

        <button
          onClick={() => void load()}
          disabled={loading}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh reports"}
        </button>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
        Data source: authenticated EnterpriseX REST API · Last updated: {lastUpdated || "Not yet loaded"}
      </div>

      <section className="grid gap-5 xl:grid-cols-3">
        {sections.map(section => {
          const data = reports[section.name] || {};

          return (
            <article key={section.name} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 p-5">
                <h2 className="font-semibold text-slate-900">{section.name}</h2>
                <p className="mt-1 text-xs text-slate-500">{section.description}</p>
              </div>

              <div className="divide-y divide-slate-100">
                {section.fields.map(field => (
                  <div key={field} className="flex items-center justify-between gap-3 p-4">
                    <span className="text-xs text-slate-500">
                      {field.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase())}
                    </span>
                    <span className="text-right text-sm font-semibold text-slate-900">
                      {loading ? "..." : display(data[field])}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Reporting methodology</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Metrics are retrieved from the Finance, Inventory and Sales API summary
          endpoints. These are live organization-scoped API responses, not
          hardcoded dashboard values. The dashboard does not claim predictive
          analytics or AI-generated financial forecasts.
        </p>
      </section>
    </main>
  );
}
