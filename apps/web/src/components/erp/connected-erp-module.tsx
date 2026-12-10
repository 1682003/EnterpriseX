"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type ModuleType = "finance" | "inventory" | "sales";

type Row = Record<string, unknown>;

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4401/api/v1";

const input =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500";

const primary =
  "rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";

const secondary =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";

function money(value: unknown) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value ?? 0));
}

function label(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function ConnectedErpModule({
  module
}: {
  module: ModuleType;
}) {
  const [token, setToken] = useState("");
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState("ASSET");

  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [orderNumber, setOrderNumber] = useState("");

  const titles = {
    finance: "Finance & Accounting",
    inventory: "Inventory Management",
    sales: "Sales Management"
  };

  const request = useCallback(
    async (path: string, method = "GET", body?: unknown) => {
      const response = await fetch(`${API}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store"
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.error?.message ||
          result?.message ||
          `API request failed (${response.status})`
        );
      }

      return result?.data;
    },
    [token]
  );

  const load = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError("");

    try {
      if (module === "finance") {
        const [summary, accounts, journals] = await Promise.all([
          request("/finance/summary"),
          request("/finance/accounts"),
          request("/finance/journals")
        ]);

        setData({
          summary,
          accounts,
          journals
        });
      }

      if (module === "inventory") {
        const [summary, stock, movements] = await Promise.all([
          request("/inventory/summary"),
          request("/inventory/stock"),
          request("/inventory/movements")
        ]);

        setData({
          summary,
          stock,
          movements
        });
      }

      if (module === "sales") {
        const [summary, customers, orders, products] = await Promise.all([
          request("/sales/summary"),
          request("/sales/customers"),
          request("/sales/orders"),
          request("/inventory/products")
        ]);

        setData({
          summary,
          customers,
          orders,
          products
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load module."
      );
    } finally {
      setLoading(false);
    }
  }, [module, request, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setToken(
        sessionStorage.getItem("enterprisex_access_token") || ""
      );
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

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request("/finance/accounts", "POST", {
        code,
        name,
        type
      });

      setCode("");
      setName("");
      setShowForm(false);
      setNotice("Account created successfully.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account creation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createSalesOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request("/sales/orders", "POST", {
        number: orderNumber,
        customerId,
        lines: [
          {
            productId,
            quantity: Number(quantity),
            unitPrice: Number(unitPrice),
            taxRate: 0
          }
        ]
      });

      setOrderNumber("");
      setCustomerId("");
      setProductId("");
      setQuantity("1");
      setUnitPrice("0");
      setShowForm(false);
      setNotice("Sales order created successfully.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Order creation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmOrder(id: string) {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request(`/sales/orders/${id}/confirm`, "POST", {});
      setNotice("Sales order confirmed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirmation failed.");
    } finally {
      setBusy(false);
    }
  }

  const summary = (data.summary || {}) as Row;

  const list = (key: string): Row[] =>
    Array.isArray(data[key]) ? (data[key] as Row[]) : [];

  const cards =
    module === "finance"
      ? [
          ["Active accounts", summary.activeAccounts],
          ["Posted journals", summary.postedJournalEntries],
          ["Outstanding receivables", money(summary.outstandingReceivables)],
          ["Payments received", money(summary.totalPaymentsReceived)]
        ]
      : module === "inventory"
      ? [
          ["Active products", summary.activeProducts],
          ["Warehouses", summary.activeWarehouses],
          ["Stock movements", summary.movementCount],
          ["Inbound quantity", summary.inboundQuantity]
        ]
      : [
          ["Total orders", summary.totalOrders],
          ["Draft orders", summary.draftOrders],
          ["Confirmed orders", summary.confirmedOrders],
          ["Order value", money(summary.orderValue)]
        ];

  const tableData =
    module === "finance"
      ? list("accounts")
      : module === "inventory"
      ? list("stock")
      : list("orders");

  const columns =
    module === "finance"
      ? ["code", "name", "type", "isActive"]
      : module === "inventory"
      ? ["product", "warehouse", "quantity", "movementCount"]
      : ["number", "status", "totalAmount", "orderDate"];

  if (!token && !loading) {
    return (
      <main className="space-y-5">
        <h1 className="text-2xl font-bold text-slate-900">
          {titles[module]}
        </h1>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
          No authenticated session found. Please log in through the Procurement
          workspace first. The modules require an authorized API token.
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-indigo-600">
            EnterpriseX ERP · Live API
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {titles[module]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Organization-scoped business data from PostgreSQL.
          </p>
        </div>

        <div className="flex gap-2">
          <button className={secondary} onClick={() => void load()}>
            Refresh
          </button>

          {(module === "finance" || module === "sales") && (
            <button
              className={primary}
              onClick={() => setShowForm(!showForm)}
            >
              {showForm ? "Close form" : module === "finance" ? "Add account" : "Create order"}
            </button>
          )}
        </div>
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

      {showForm && module === "finance" && (
        <form
          onSubmit={createAccount}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-4"
        >
          <input
            className={input}
            placeholder="Account code"
            value={code}
            onChange={e => setCode(e.target.value)}
            required
          />
          <input
            className={input}
            placeholder="Account name"
            value={name}
            onChange={e => setName(e.target.value)}
            required
          />
          <select
            className={input}
            value={type}
            onChange={e => setType(e.target.value)}
          >
            {["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"].map(v => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button className={primary} disabled={busy}>
            {busy ? "Saving..." : "Create account"}
          </button>
        </form>
      )}

      {showForm && module === "sales" && (
        <form
          onSubmit={createSalesOrder}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2"
        >
          <input
            className={input}
            placeholder="Order number"
            value={orderNumber}
            onChange={e => setOrderNumber(e.target.value)}
            required
          />

          <select
            className={input}
            value={customerId}
            onChange={e => setCustomerId(e.target.value)}
            required
          >
            <option value="">Select customer</option>
            {list("customers").map(c => (
              <option key={String(c.id)} value={String(c.id)}>
                {label(c.name)}
              </option>
            ))}
          </select>

          <select
            className={input}
            value={productId}
            onChange={e => setProductId(e.target.value)}
            required
          >
            <option value="">Select product</option>
            {list("products").map(p => (
              <option key={String(p.id)} value={String(p.id)}>
                {label(p.sku)} — {label(p.name)}
              </option>
            ))}
          </select>

          <input
            className={input}
            type="number"
            min="0.0001"
            step="0.0001"
            value={quantity}
            onChange={e => setQuantity(e.target.value)}
            required
          />

          <input
            className={input}
            type="number"
            min="0"
            step="0.01"
            value={unitPrice}
            onChange={e => setUnitPrice(e.target.value)}
            required
          />

          <button className={primary} disabled={busy}>
            {busy ? "Creating..." : "Create draft order"}
          </button>
        </form>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([title, value]) => (
          <article
            key={String(title)}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <p className="text-sm text-slate-500">{String(title)}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {loading ? "..." : label(value)}
            </p>
          </article>
        ))}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="font-semibold text-slate-900">
              {module === "finance"
                ? "Chart of accounts"
                : module === "inventory"
                ? "Current stock balances"
                : "Sales orders"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {tableData.length} records loaded from the API
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            API connected
          </span>
        </div>

        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading records...</p>
        ) : tableData.length === 0 ? (
          <p className="p-8 text-sm text-slate-500">
            No records found for this organization.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {columns.map(c => (
                    <th key={c} className="px-5 py-3 font-semibold">
                      {c}
                    </th>
                  ))}
                  {module === "sales" && (
                    <th className="px-5 py-3">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableData.map((row, index) => (
                  <tr key={String(row.id || index)} className="hover:bg-slate-50">
                    {columns.map(c => {
                      const value =
                        c === "product" || c === "warehouse"
                          ? (row[c] as Row | undefined)?.name
                          : row[c];

                      return (
                        <td key={c} className="px-5 py-4 text-slate-700">
                          {c === "totalAmount" ? money(value) : label(value)}
                        </td>
                      );
                    })}

                    {module === "sales" && (
                      <td className="px-5 py-4">
                        {String(row.status) === "DRAFT" && (
                          <button
                            className={secondary}
                            disabled={busy}
                            onClick={() => void confirmOrder(String(row.id))}
                          >
                            Confirm
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {module === "finance" && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Recent journal entries</h2>
          <div className="mt-4 space-y-3">
            {list("journals").slice(0, 8).map(j => (
              <div
                key={String(j.id)}
                className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3 text-sm"
              >
                <span className="font-medium">{label(j.number)} · {label(j.description)}</span>
                <span className="text-slate-500">{label(j.status)}</span>
              </div>
            ))}
            {list("journals").length === 0 && (
              <p className="text-sm text-slate-500">No journal entries found.</p>
            )}
          </div>
        </section>
      )}

      {module === "inventory" && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Recent stock movements</h2>
          <div className="mt-4 space-y-3">
            {list("movements").slice(0, 10).map(m => (
              <div
                key={String(m.id)}
                className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3 text-sm"
              >
                <span>{label((m.product as Row | undefined)?.name)}</span>
                <span className="font-medium">{label(m.type)} · {label(m.quantity)}</span>
              </div>
            ))}
            {list("movements").length === 0 && (
              <p className="text-sm text-slate-500">No stock movements found.</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}



