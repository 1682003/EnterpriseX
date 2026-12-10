"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001/api/v1";

type ApiRow = Record<string, string | number | boolean | null>;

type Result = {
  success?: boolean;
  data?: Record<string, unknown>;
  error?: { message?: string };
};

export default function IntegrationsPage() {
  const [token, setToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [organizationSlug, setOrganizationSlug] = useState("enterprisex-demo");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("EnterpriseX notification");
  const [documentName, setDocumentName] = useState("integration-note.txt");
  const [documentText, setDocumentText] = useState("EnterpriseX integration document");
  const [csv, setCsv] = useState("externalReference,amount,currency\nEXT-001,1250.00,INR");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [deliveries, setDeliveries] = useState<ApiRow[]>([]);
  const [documents, setDocuments] = useState<ApiRow[]>([]);
  const [syncHistory, setSyncHistory] = useState<ApiRow[]>([]);
  const [imports, setImports] = useState<ApiRow[]>([]);
  const [events, setEvents] = useState<ApiRow[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = sessionStorage.getItem("enterprisex_access_token");
      const refresh = sessionStorage.getItem("enterprisex_refresh_token");
      if (saved) setToken(saved);
      if (refresh) setRefreshToken(refresh);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const api = useCallback(async (path: string, method = "GET", body?: unknown) => {
    const response = await fetch(API + path, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || `Request failed: ${response.status}`);
    return data as Result;
  }, [token]);

  async function run(label: string, action: () => Promise<unknown>) {
    setBusy(true);
    setResult("");
    try {
      const data = await action();
      setResult(`${label}\n${JSON.stringify(data, null, 2)}`);
      await loadData();
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    await run("Login", async () => {
      const response = await fetch(API + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationSlug, email, password })
      });
      const data = await response.json();
      if (!response.ok || !data.data?.accessToken) {
        throw new Error(data.error?.message || "Login failed.");
      }
      sessionStorage.setItem("enterprisex_access_token", data.data.accessToken);
      sessionStorage.setItem("enterprisex_refresh_token", data.data.refreshToken);
      setToken(data.data.accessToken);
      setRefreshToken(data.data.refreshToken);
      setPassword("");
      return data.data.user;
    });
  }

  const loadData = useCallback(async () => {
    if (!token) return;

    const tasks: Array<{
      path: string;
      key: string;
      setter: (items: ApiRow[]) => void;
    }> = [
      { path: "/email/deliveries", key: "deliveries", setter: setDeliveries },
      { path: "/documents", key: "documents", setter: setDocuments },
      { path: "/vendors/sync-history", key: "history", setter: setSyncHistory },
      { path: "/accounting/imports", key: "imports", setter: setImports },
      { path: "/webhooks/events", key: "events", setter: setEvents }
    ];

    await Promise.all(tasks.map(async ({ path, key, setter }) => {
      try {
        const response = await api("/integrations" + path);
        const items = response.data?.[key];
        setter(Array.isArray(items) ? items as ApiRow[] : []);
      } catch {
        setter([]);
      }
    }));
  }, [api, token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);
  function logout() {
    if (refreshToken) {
      void fetch(API + "/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken })
      });
    }
    sessionStorage.removeItem("enterprisex_access_token");
    sessionStorage.removeItem("enterprisex_refresh_token");
    setToken("");
    setRefreshToken("");
    setResult("Logged out.");
  }

  if (!token) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Integrations</h1>
        <p className="mt-2 text-sm text-slate-500">Sign in to manage external integration workflows.</p>
        <form onSubmit={login} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Organization slug
            <input className="mt-1 w-full rounded-lg border p-3" value={organizationSlug} onChange={e => setOrganizationSlug(e.target.value)} required />
          </label>
          <label className="block text-sm font-medium">Email
            <input type="email" className="mt-1 w-full rounded-lg border p-3" value={email} onChange={e => setEmail(e.target.value)} required />
          </label>
          <label className="block text-sm font-medium">Password
            <input type="password" className="mt-1 w-full rounded-lg border p-3" value={password} onChange={e => setPassword(e.target.value)} required />
          </label>
          <button disabled={busy} className="w-full rounded-lg bg-indigo-600 p-3 font-semibold text-white disabled:opacity-50">
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>
        {result && <pre className="mt-4 whitespace-pre-wrap text-sm text-rose-600">{result}</pre>}
      </section>
    );
  }

  const card = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
  const button = "rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
  const input = "mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Integration Center</h1>
          <p className="mt-1 text-sm text-slate-500">Email, documents, vendor synchronization, accounting and webhooks.</p>
        </div>
        <div className="flex gap-2">
          <button className={button} onClick={() => void run("Refresh", loadData)} disabled={busy}>Refresh data</button>
          <button className="rounded-lg border px-4 py-2 text-sm" onClick={logout}>Logout</button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className={card}>
          <h2 className="font-semibold">Email delivery</h2>
          <p className="mt-1 text-xs text-slate-500">Mock provider; no real email is sent.</p>
          <input className={input} type="email" placeholder="Recipient email" value={recipient} onChange={e => setRecipient(e.target.value)} />
          <input className={input} placeholder="Subject" value={subject} onChange={e => setSubject(e.target.value)} />
          <button className={`${button} mt-3`} disabled={busy} onClick={() => void run("Email delivery", () => api("/integrations/email/send", "POST", { recipient, subject, template: "GENERAL", payload: {} }))}>Send test email</button>
          <p className="mt-3 text-xs text-slate-500">{deliveries.length} delivery records</p>
          {deliveries.filter(item => item.status === "FAILED").slice(0, 3).map(item => (
            <button key={String(item.id ?? "")} className="mt-2 block text-xs text-indigo-600 underline" onClick={() => void run("Retry delivery", () => api(`/integrations/email/${item.id}/retry`, "POST", {}))}>Retry {item.recipient}</button>
          ))}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Document storage</h2>
          <p className="mt-1 text-xs text-slate-500">Files are stored on the API server filesystem.</p>
          <input className={input} value={documentName} onChange={e => setDocumentName(e.target.value)} placeholder="File name" />
          <textarea className={input} rows={3} value={documentText} onChange={e => setDocumentText(e.target.value)} />
          <button className={`${button} mt-3`} disabled={busy} onClick={() => void run("Document upload", () => api("/integrations/documents", "POST", { fileName: documentName, mimeType: "text/plain", category: "GENERAL", contentBase64: btoa(documentText) }))}>Upload document</button>
          <p className="mt-3 text-xs text-slate-500">{documents.length} stored documents</p>
          {documents.slice(0, 5).map(item => (
            <a key={String(item.id ?? "")} className="mt-2 block text-xs text-indigo-600 underline" href={`${API}/integrations/documents/${item.id}/download`} onClick={async e => {
              e.preventDefault();
              try {
                const response = await fetch(`${API}/integrations/documents/${item.id}/download`, { headers: { Authorization: `Bearer ${token}` } });
                if (!response.ok) throw new Error("Download failed.");
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = String(item.fileName ?? "document");
                link.click();
                URL.revokeObjectURL(url);
              } catch (error) { setResult(error instanceof Error ? error.message : "Download failed."); }
            }}>{item.fileName} · Download</a>
          ))}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Vendor synchronization</h2>
          <p className="mt-1 text-xs text-slate-500">Read-only mock synchronization; vendor records are unchanged.</p>
          <button className={`${button} mt-4`} disabled={busy} onClick={() => void run("Vendor sync", () => api("/integrations/vendors/sync", "POST", {}))}>Run vendor sync</button>
          <p className="mt-3 text-xs text-slate-500">{syncHistory.length} synchronization records</p>
          {syncHistory.slice(0, 4).map(item => <p key={String(item.id ?? "")} className="mt-2 text-xs">{item.status} · {item.recordsSynced} records</p>)}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Accounting CSV import</h2>
          <p className="mt-1 text-xs text-slate-500">Validates and records import results; does not post ledger entries.</p>
          <textarea className={input} rows={4} value={csv} onChange={e => setCsv(e.target.value)} />
          <button className={`${button} mt-3`} disabled={busy} onClick={() => void run("Accounting import", () => api("/integrations/accounting/import", "POST", { fileName: "accounting-import.csv", csv }))}>Validate import</button>
          <p className="mt-3 text-xs text-slate-500">{imports.length} import records</p>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Accounting export</h2>
          <p className="mt-1 text-xs text-slate-500">Export purchase orders as CSV.</p>
          <button className={`${button} mt-4`} disabled={busy} onClick={() => void run("Accounting export", async () => {
            const response = await fetch(API + "/integrations/accounting/export", { headers: { Authorization: `Bearer ${token}` } });
            if (!response.ok) throw new Error("Export failed.");
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "purchase-orders.csv";
            link.click();
            URL.revokeObjectURL(url);
            return { downloaded: true };
          })}>Download CSV export</button>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Webhook events</h2>
          <p className="mt-1 text-xs text-slate-500">Signed inbound events are accepted by the API endpoint.</p>
          <p className="mt-4 text-3xl font-bold text-slate-900">{events.length}</p>
          <p className="text-xs text-slate-500">Received webhook events</p>
          <p className="mt-3 text-xs text-slate-500">POST /api/v1/integrations/webhooks/receive</p>
          <p className="text-xs text-slate-500">Requires HMAC-SHA256 signature and admin access.</p>
        </section>
      </div>

      {result && <section className={card}>
        <div className="mb-2 flex justify-between">
          <h2 className="font-semibold">Latest operation</h2>
          <button className="text-sm text-indigo-600" onClick={() => setResult("")}>Clear</button>
        </div>
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-700">{result}</pre>
      </section>}
    </div>
  );
}





