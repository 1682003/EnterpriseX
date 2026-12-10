"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4401/api/v1";

type Row = Record<string, unknown>;

const input = "rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500";
const button = "rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50";

export default function ApprovalsPage() {
  const [token, setToken] = useState("");
  const [approvals, setApprovals] = useState<Row[]>([]);
  const [orders, setOrders] = useState<Row[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const request = useCallback(async (path: string, options: RequestInit = {}) => {
    const response = await fetch(API + path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      },
      cache: "no-store"
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result?.error?.message ||
        result?.message ||
        `Request failed: HTTP ${response.status}`
      );
    }

    return result.data;
  }, [token]);

  const load = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError("");

    try {
      const [approvalData, workflowData] = await Promise.all([
        request("/workflows/approvals/pending"),
        request("/workflows")
      ]);

      const approvalRows = Array.isArray(approvalData)
        ? approvalData
        : approvalData?.approvals || [];

      const orderRows = Array.isArray(workflowData)
        ? workflowData
        : workflowData?.orders || workflowData?.purchaseOrders || [];

      setApprovals(approvalRows);
      setOrders(orderRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load approvals.");
    } finally {
      setLoading(false);
    }
  }, [request, token]);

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

  async function decide(id: string, action: "APPROVE" | "REJECT") {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request(`/workflows/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({
          action,
          note: notes[id] || undefined
        })
      });

      setNotice(
        action === "APPROVE"
          ? "Approval recorded successfully."
          : "Rejection recorded successfully."
      );

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Decision failed.");
    } finally {
      setBusy(false);
    }
  }

  const pendingCount = approvals.length;
  const approvedCount = orders.filter(o => String(o.status) === "APPROVED").length;
  const rejectedCount = approvals.filter(a => String(a.status) === "REJECTED").length;

  if (!token && !loading) {
    return (
      <main className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Approval Center</h1>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
          Please sign in through Procurement or Integrations first.
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            EnterpriseX · Workflow Management
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Approval Center
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review and decide pending purchase approvals.
          </p>
        </div>

        <button className={`${button} bg-indigo-600 text-white`} onClick={() => void load()}>
          Refresh
        </button>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["Pending decisions", pendingCount],
          ["Approved purchase orders", approvedCount],
          ["Rejected requests", rejectedCount]
        ].map(([title, value]) => (
          <article key={String(title)} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{title}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {loading ? "..." : String(value)}
            </p>
          </article>
        ))}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-semibold text-slate-900">Pending approval requests</h2>
          <p className="mt-1 text-xs text-slate-500">
            Decisions are submitted to the authenticated workflow API.
          </p>
        </div>

        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading approval requests...</p>
        ) : approvals.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-semibold text-slate-700">No pending approvals</p>
            <p className="mt-1 text-sm text-slate-500">
              New requests will appear here when submitted.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {approvals.map(approval => {
              const id = String(approval.resourceId || approval.id);
              const order = orders.find(o => String(o.id) === id);

              return (
                <article key={String(approval.id)} className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {String(order?.number || approval.resourceType || "Approval request")}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Requested by: {String((approval.requestedBy as Row | undefined)?.name || "User")}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {String(approval.requestedAt || approval.createdAt || "")}
                      </p>
                      {typeof approval.reason === "string" && approval.reason.length > 0 && (
                        <p className="mt-2 text-sm text-slate-600">
                          {String(approval.reason)}
                        </p>
                      )}
                    </div>

                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                      {String(approval.status || "PENDING")}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      className={`${input} min-w-0 flex-1`}
                      placeholder="Decision note (optional)"
                      value={notes[id] || ""}
                      onChange={e => setNotes(current => ({
                        ...current,
                        [id]: e.target.value
                      }))}
                    />

                    <button
                      className={`${button} bg-emerald-600 text-white`}
                      disabled={busy}
                      onClick={() => void decide(id, "APPROVE")}
                    >
                      Approve
                    </button>

                    <button
                      className={`${button} bg-red-600 text-white`}
                      disabled={busy}
                      onClick={() => void decide(id, "REJECT")}
                    >
                      Reject
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

