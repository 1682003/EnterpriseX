"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardList,
  Clock3,
  LogIn,
  LogOut,
  PackageCheck,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Truck,
  XCircle
} from "lucide-react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001/api/v1";

type User = {
  id: string;
  name?: string;
  email?: string;
  role?: string;
};

type Vendor = {
  id: string;
  code: string;
  name: string;
  paymentTerms?: number;
};

type Product = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  costPrice: string | number;
};

type Warehouse = {
  id: string;
  code: string;
  name: string;
};

type PurchaseOrder = {
  id: string;
  number: string;
  status: string;
  totalAmount: string | number;
  orderDate?: string;
  expectedDate?: string;
  vendor?: Vendor;
  lines?: Array<{
    id: string;
    productId: string;
    description?: string;
    quantity: string | number;
    receivedQty: string | number;
    unitPrice: string | number;
    lineTotal: string | number;
    product?: Product;
  }>;
};

type Approval = {
  id: string;
  status: string;
  resourceId: string;
  resourceType: string;
  reason?: string;
  requestedAt?: string;
  requestedBy?: { name?: string; email?: string };
};

type ApiResult<T> = {
  success?: boolean;
  data?: T;
  error?: { message?: string; code?: string };
  message?: string;
};

type DraftLine = {
  productId: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
};

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const buttonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

const buttonSecondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50";

function money(value: string | number | undefined) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function dateText(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN");
}

function getArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.purchaseOrders)) return obj.purchaseOrders as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.approvals)) return obj.approvals as T[];
  }
  return [];
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700",
    PENDING_APPROVAL: "bg-amber-100 text-amber-800",
    APPROVED: "bg-blue-100 text-blue-800",
    PARTIALLY_RECEIVED: "bg-violet-100 text-violet-800",
    RECEIVED: "bg-emerald-100 text-emerald-800",
    CANCELLED: "bg-red-100 text-red-700",
    REJECTED: "bg-red-100 text-red-700",
    PENDING: "bg-amber-100 text-amber-800"
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[status] || "bg-slate-100 text-slate-700"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function ProcurementPage() {
  const [token, setToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [organizationSlug, setOrganizationSlug] = useState("enterprisex-demo");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: "", quantity: "1", unitPrice: "", taxRate: "0" }
  ]);

  const [receiptOrder, setReceiptOrder] = useState<PurchaseOrder | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({});
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [assistantText, setAssistantText] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<"orders" | "approvals">("orders");

  const request = useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      headers.set("Content-Type", "application/json");
      if (token) headers.set("Authorization", "Bearer " + token);

      const response = await fetch(API_BASE + path, {
        ...options,
        headers,
        cache: "no-store"
      });

      const result = (await response.json().catch(() => ({}))) as ApiResult<T>;

      if (!response.ok || result.success === false) {
        throw new Error(
          result.error?.message ||
            result.message ||
            "Request failed with HTTP " + response.status
        );
      }

      return result.data as T;
    },
    [token]
  );

  const clearSession = useCallback(() => {
    sessionStorage.removeItem("enterprisex_access_token");
    sessionStorage.removeItem("enterprisex_refresh_token");
    setToken("");
    setRefreshToken("");
    setUser(null);
    setOrders([]);
    setApprovals([]);
    setVendors([]);
    setProducts([]);
    setWarehouses([]);
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");

    try {
      const [workflowData, approvalData, catalogData] = await Promise.all([
        request<unknown>("/workflows"),
        request<unknown>("/workflows/approvals/pending"),
        request<{
          vendors?: Vendor[];
          products?: Product[];
          warehouses?: Warehouse[];
        }>("/workflows/catalog")
      ]);

      setOrders(getArray<PurchaseOrder>(workflowData));
      setApprovals(getArray<Approval>(approvalData));
      setVendors(catalogData?.vendors || []);
      setProducts(catalogData?.products || []);
      setWarehouses(catalogData?.warehouses || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load procurement data.");
    } finally {
      setLoading(false);
    }
  }, [request, token]);

  const loadUser = useCallback(async () => {
    if (!token) return;
    try {
      const data = await request<User>("/auth/me");
      setUser(data);
    } catch {
      clearSession();
    }
  }, [clearSession, request, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const savedToken = sessionStorage.getItem("enterprisex_access_token");
      const savedRefresh = sessionStorage.getItem("enterprisex_refresh_token");
      if (savedToken) setToken(savedToken);
      if (savedRefresh) setRefreshToken(savedRefresh);
      setReady(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || !token) return;

    const timer = window.setTimeout(() => {
      void loadUser();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [ready, token, loadUser]);

  useEffect(() => {
    if (!user) return;

    const timer = window.setTimeout(() => {
      void loadDashboard();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [user, loadDashboard]);

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch(API_BASE + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationSlug,
          email,
          password
        })
      });

      const result = (await response.json()) as ApiResult<{
        accessToken: string;
        refreshToken: string;
      }>;

      if (!response.ok || !result.data?.accessToken) {
        throw new Error(
          result.error?.message || "Login failed. Check organization, email and password."
        );
      }

      sessionStorage.setItem("enterprisex_access_token", result.data.accessToken);
      sessionStorage.setItem("enterprisex_refresh_token", result.data.refreshToken);
      setRefreshToken(result.data.refreshToken);
      setToken(result.data.accessToken);
      setNotice("Login successful.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      if (refreshToken) {
        await fetch(API_BASE + "/auth/logout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken })
        });
      }
    } catch {
      // Local session is cleared even if the API is unreachable.
    }
    clearSession();
    setNotice("You have been logged out.");
  }

  function updateLine(index: number, field: keyof DraftLine, value: string) {
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, [field]: value } : line))
    );
  }

  const estimatedTotal = useMemo(() => {
    return lines.reduce((sum, line) => {
      const quantity = Number(line.quantity || 0);
      const price = Number(line.unitPrice || 0);
      const tax = Number(line.taxRate || 0);
      return sum + quantity * price * (1 + tax / 100);
    }, 0);
  }, [lines]);

  async function createOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        vendorId,
        expectedDate: expectedDate ? new Date(expectedDate).toISOString() : undefined,
        notes,
        lines: lines.map((line) => ({
          productId: line.productId,
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          taxRate: Number(line.taxRate || 0)
        }))
      };

      await request("/workflows", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setShowCreate(false);
      setVendorId("");
      setExpectedDate("");
      setNotes("");
      setLines([{ productId: "", quantity: "1", unitPrice: "", taxRate: "0" }]);
      setNotice("Purchase order created successfully.");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create purchase order.");
    } finally {
      setBusy(false);
    }
  }

  async function submitOrder(id: string) {
    setBusy(true);
    setError("");
    try {
      await request("/workflows/" + id + "/submit", {
        method: "POST",
        body: JSON.stringify({})
      });
      setNotice("Purchase order submitted for approval.");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit order.");
    } finally {
      setBusy(false);
    }
  }

  async function decideApproval(id: string, action: "APPROVE" | "REJECT") {
    setBusy(true);
    setError("");
    try {
      await request("/workflows/" + id + "/decision", {
        method: "POST",
        body: JSON.stringify({
          action,
          note: decisionNotes[id] || undefined
        })
      });
      setNotice("Approval decision recorded.");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval decision failed.");
    } finally {
      setBusy(false);
    }
  }

  function openReceipt(order: PurchaseOrder) {
    setReceiptOrder(order);
    setWarehouseId(warehouses[0]?.id || "");
    const quantities: Record<string, string> = {};
    (order.lines || []).forEach((line) => {
      const remaining =
        Number(line.quantity || 0) - Number(line.receivedQty || 0);
      quantities[line.id] = remaining > 0 ? String(remaining) : "0";
    });
    setReceiptQuantities(quantities);
  }

  async function submitReceipt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receiptOrder) return;

    setBusy(true);
    setError("");

    try {
      const receiptLines = (receiptOrder.lines || [])
        .map((line) => ({
          purchaseOrderLineId: line.id,
          quantity: Number(receiptQuantities[line.id] || 0)
        }))
        .filter((line) => line.quantity > 0);

      if (!receiptLines.length) {
        throw new Error("Enter a quantity greater than zero for at least one item.");
      }

      if (!warehouseId) {
        throw new Error("Select a warehouse.");
      }

      await request("/workflows/" + receiptOrder.id + "/receipts", {
        method: "POST",
        headers: {
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({
          warehouseId,
          lines: receiptLines
        })
      });

      setReceiptOrder(null);
      setNotice("Goods receipt completed. Inventory movements have been recorded.");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Goods receipt failed.");
    } finally {
      setBusy(false);
    }
  }

  async function getAssistant(order: PurchaseOrder) {
    setError("");
    try {
      const data = await request<unknown>(
        "/workflows/" + order.id + "/assistant"
      );
      setAssistantText((current) => ({
        ...current,
        [order.id]: JSON.stringify(data, null, 2)
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant request failed.");
    }
  }

  const stats = useMemo(
    () => ({
      total: orders.length,
      pending: orders.filter((order) => order.status === "PENDING_APPROVAL").length,
      approved: orders.filter((order) =>
        ["APPROVED", "PARTIALLY_RECEIVED"].includes(order.status)
      ).length,
      received: orders.filter((order) => order.status === "RECEIVED").length
    }),
    [orders]
  );

  if (!ready) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-500">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin" /> Loading session...
      </div>
    );
  }

  if (!token || !user) {
    return (
      <main className="flex min-h-[75vh] items-center justify-center px-4 py-10">
        <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl md:grid-cols-2">
          <div className="hidden flex-col justify-between bg-slate-950 p-9 text-white md:flex">
            <div>
              <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-blue-300">
                EnterpriseX ERP
              </p>
              <h1 className="mt-4 text-3xl font-bold leading-tight">
                Procurement workflow management.
              </h1>
              <p className="mt-4 text-sm leading-6 text-slate-300">
                Create purchase orders, manage approvals and record goods
                receipts through one secure workflow.
              </p>
            </div>
            <p className="text-xs text-slate-400">
              Organization-scoped access · Role-based authorization
            </p>
          </div>

          <div className="p-7 sm:p-10">
            <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 md:hidden">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Welcome back</h2>
            <p className="mt-2 text-sm text-slate-500">
              Sign in to access your procurement workspace.
            </p>

            {error && (
              <div className="mt-5 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-5 w-5 shrink-0" />
                {error}
              </div>
            )}

            <form onSubmit={login} className="mt-7 space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Organization slug
                <input
                  className={inputClass + " mt-1.5"}
                  value={organizationSlug}
                  onChange={(event) => setOrganizationSlug(event.target.value)}
                  required
                  autoComplete="organization"
                />
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Email address
                <input
                  className={inputClass + " mt-1.5"}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  autoComplete="username"
                  placeholder="you@company.com"
                />
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Password
                <input
                  className={inputClass + " mt-1.5"}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                />
              </label>

              <button className={buttonPrimary + " w-full py-3"} disabled={busy}>
                {busy ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {busy ? "Signing in..." : "Sign in securely"}
              </button>
            </form>

            <p className="mt-6 text-xs leading-5 text-slate-400">
              Use an account created through the EnterpriseX admin user
              management or bootstrap process. This page does not create
              accounts automatically.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6 pb-10">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>EnterpriseX</span>
            <ArrowRight className="h-3.5 w-3.5" />
            <span>Procurement</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Procurement workspace
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Purchase orders, approvals and goods receipt management.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-2 text-right">
            <p className="text-sm font-semibold text-slate-800">
              {user.name || user.email || "Signed in"}
            </p>
            <p className="text-xs text-slate-500">
              {(user.role || "USER").replaceAll("_", " ")}
            </p>
          </div>
          <button
            className={buttonSecondary}
            onClick={() => loadDashboard()}
            disabled={loading}
          >
            <RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />
            Refresh
          </button>
          <button className={buttonSecondary} onClick={logout}>
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
          <button className="ml-auto font-semibold" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-5 w-5" />
          {notice}
          <button className="ml-auto font-semibold" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Purchase orders", value: stats.total, icon: ClipboardList },
          { label: "Awaiting approval", value: stats.pending, icon: Clock3 },
          { label: "Ready for receipt", value: stats.approved, icon: Truck },
          { label: "Fully received", value: stats.received, icon: PackageCheck }
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">{item.label}</p>
              <item.icon className="h-5 w-5 text-blue-600" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">{item.value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">Purchase workflow</h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage the complete purchase-to-pay process.
            </p>
          </div>
          <button
            className={buttonPrimary}
            onClick={() => setShowCreate(true)}
            disabled={!vendors.length || !products.length}
          >
            <Plus className="h-4 w-4" />
            Create purchase order
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-100 px-5">
          <button
            onClick={() => setActiveTab("orders")}
            className={
              "border-b-2 px-3 py-3 text-sm font-semibold " +
              (activeTab === "orders"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500")
            }
          >
            Purchase orders ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab("approvals")}
            className={
              "border-b-2 px-3 py-3 text-sm font-semibold " +
              (activeTab === "approvals"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500")
            }
          >
            Pending approvals ({approvals.length})
          </button>
        </div>

        {activeTab === "orders" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Vendor</th>
                  <th className="px-5 py-3">Order date</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {order.number}
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {order.vendor?.name || "Vendor"}
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {dateText(order.orderDate)}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-800">
                      {money(order.totalAmount)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        {order.status === "DRAFT" && (
                          <button
                            className={buttonSecondary}
                            disabled={busy}
                            onClick={() => submitOrder(order.id)}
                          >
                            <Send className="h-3.5 w-3.5" /> Submit
                          </button>
                        )}
                        {["APPROVED", "PARTIALLY_RECEIVED"].includes(order.status) && (
                          <button
                            className={buttonSecondary}
                            disabled={busy || !warehouses.length}
                            onClick={() => openReceipt(order)}
                          >
                            <PackageCheck className="h-3.5 w-3.5" /> Receive
                          </button>
                        )}
                        <button
                          className={buttonSecondary}
                          onClick={() => getAssistant(order)}
                        >
                          <Bot className="h-3.5 w-3.5" /> AI guide
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!orders.length && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center">
                      <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-3 font-medium text-slate-700">
                        No purchase orders found
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Create your first purchase order to begin.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {approvals.map((approval) => {
              const relatedOrder = orders.find(
                (order) => order.id === approval.resourceId
              );
              return (
                <div
                  key={approval.id}
                  className="flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {relatedOrder?.number || approval.resourceType}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Requested by: {approval.requestedBy?.name || "Requester"} ·{" "}
                      {dateText(approval.requestedAt)}
                    </p>
                    {approval.reason && (
                      <p className="mt-1 text-sm text-slate-600">
                        {approval.reason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className={inputClass + " min-w-[180px]"}
                      placeholder="Decision note (optional)"
                      value={decisionNotes[approval.resourceId] || ""}
                      onChange={(event) =>
                        setDecisionNotes((current) => ({
                          ...current,
                          [approval.resourceId]: event.target.value
                        }))
                      }
                    />
                    <button
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      disabled={busy}
                      onClick={() =>
                        decideApproval(approval.resourceId, "APPROVE")
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </button>
                    <button
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      disabled={busy}
                      onClick={() =>
                        decideApproval(approval.resourceId, "REJECT")
                      }
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
            {!approvals.length && (
              <div className="p-12 text-center text-sm text-slate-500">
                <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-emerald-500" />
                No pending approvals.
              </div>
            )}
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Activity className="h-5 w-5 text-blue-600" />
            Workflow stages
          </div>
          <div className="mt-4 space-y-3 text-sm">
            {[
              ["01", "Create purchase order"],
              ["02", "Submit for approval"],
              ["03", "Manager decision"],
              ["04", "Record goods receipt"],
              ["05", "Inventory updated"]
            ].map(([number, label]) => (
              <div key={number} className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
                  {number}
                </span>
                <span className="text-slate-600">{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Bot className="h-5 w-5 text-violet-600" />
            Workflow assistant
          </div>
          <p className="mt-2 text-sm text-slate-500">
            Select AI guide on a purchase order to see its next recommended action.
            Recommendations are deterministic and do not execute transactions.
          </p>
          {Object.entries(assistantText).length > 0 ? (
            <div className="mt-4 space-y-3">
              {Object.entries(assistantText).map(([id, content]) => (
                <pre
                  key={id}
                  className="max-h-52 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-emerald-300"
                >
                  {content}
                </pre>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-lg bg-violet-50 p-4 text-sm text-violet-800">
              Assistant recommendations will appear here.
            </div>
          )}
        </div>
      </section>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-6 w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Create purchase order
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Select a vendor and add products.
                </p>
              </div>
              <button
                className={buttonSecondary}
                onClick={() => setShowCreate(false)}
              >
                Close
              </button>
            </div>

            <form onSubmit={createOrder} className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Vendor *
                  <select
                    className={inputClass + " mt-1.5"}
                    value={vendorId}
                    onChange={(event) => setVendorId(event.target.value)}
                    required
                  >
                    <option value="">Select vendor</option>
                    {vendors.map((vendor) => (
                      <option key={vendor.id} value={vendor.id}>
                        {vendor.code} — {vendor.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Expected delivery date
                  <input
                    className={inputClass + " mt-1.5"}
                    type="date"
                    value={expectedDate}
                    onChange={(event) => setExpectedDate(event.target.value)}
                  />
                </label>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">Order items</h3>
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() =>
                      setLines((current) => [
                        ...current,
                        { productId: "", quantity: "1", unitPrice: "", taxRate: "0" }
                      ])
                    }
                  >
                    <Plus className="h-4 w-4" /> Add item
                  </button>
                </div>

                <div className="space-y-3">
                  {lines.map((line, index) => (
                    <div
                      key={index}
                      className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-5"
                    >
                      <label className="text-xs font-medium text-slate-600 lg:col-span-2">
                        Product *
                        <select
                          className={inputClass + " mt-1"}
                          value={line.productId}
                          onChange={(event) =>
                            updateLine(index, "productId", event.target.value)
                          }
                          required
                        >
                          <option value="">Select product</option>
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.sku} — {product.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs font-medium text-slate-600">
                        Quantity *
                        <input
                          className={inputClass + " mt-1"}
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(index, "quantity", event.target.value)
                          }
                          required
                        />
                      </label>

                      <label className="text-xs font-medium text-slate-600">
                        Unit price *
                        <input
                          className={inputClass + " mt-1"}
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPrice}
                          onChange={(event) =>
                            updateLine(index, "unitPrice", event.target.value)
                          }
                          required
                        />
                      </label>

                      <label className="text-xs font-medium text-slate-600">
                        Tax %
                        <input
                          className={inputClass + " mt-1"}
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={line.taxRate}
                          onChange={(event) =>
                            updateLine(index, "taxRate", event.target.value)
                          }
                        />
                        {lines.length > 1 && (
                          <button
                            type="button"
                            className="mt-2 text-xs font-semibold text-red-600"
                            onClick={() =>
                              setLines((current) =>
                                current.filter((_, i) => i !== index)
                              )
                            }
                          >
                            Remove item
                          </button>
                        )}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <label className="block text-sm font-medium text-slate-700">
                Notes
                <textarea
                  className={inputClass + " mt-1.5"}
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional purchase notes"
                />
              </label>

              <div className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs text-slate-500">Estimated total including tax</p>
                  <p className="text-xl font-bold text-slate-900">
                    {money(estimatedTotal)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => setShowCreate(false)}
                  >
                    Cancel
                  </button>
                  <button className={buttonPrimary} disabled={busy}>
                    {busy ? "Creating..." : "Create purchase order"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-slate-100 p-5">
              <h2 className="text-lg font-bold text-slate-900">Record goods receipt</h2>
              <p className="mt-1 text-sm text-slate-500">
                Purchase order: {receiptOrder.number}
              </p>
            </div>

            <form onSubmit={submitReceipt} className="space-y-4 p-5">
              <label className="block text-sm font-medium text-slate-700">
                Receiving warehouse *
                <select
                  className={inputClass + " mt-1.5"}
                  value={warehouseId}
                  onChange={(event) => setWarehouseId(event.target.value)}
                  required
                >
                  <option value="">Select warehouse</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.code} — {warehouse.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-3">
                {(receiptOrder.lines || []).map((line) => {
                  const remaining =
                    Number(line.quantity) - Number(line.receivedQty);
                  return (
                    <div
                      key={line.id}
                      className="grid grid-cols-2 items-center gap-3 rounded-lg border border-slate-200 p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {line.product?.name || line.description || "Product"}
                        </p>
                        <p className="text-xs text-slate-500">
                          Ordered: {line.quantity} · Received: {line.receivedQty} · Remaining: {remaining}
                        </p>
                      </div>
                      <label className="text-xs font-medium text-slate-600">
                        Receive quantity
                        <input
                          className={inputClass + " mt-1"}
                          type="number"
                          min="0"
                          max={remaining}
                          step="0.0001"
                          value={receiptQuantities[line.id] ?? "0"}
                          onChange={(event) =>
                            setReceiptQuantities((current) => ({
                              ...current,
                              [line.id]: event.target.value
                            }))
                          }
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  className={buttonSecondary}
                  onClick={() => setReceiptOrder(null)}
                >
                  Cancel
                </button>
                <button className={buttonPrimary} disabled={busy}>
                  <ArrowDownToLine className="h-4 w-4" />
                  {busy ? "Saving receipt..." : "Complete goods receipt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>EnterpriseX Procurement · Connected API workspace</span>
        <span>
          {vendors.length} vendors · {products.length} products · {warehouses.length} warehouses
        </span>
      </footer>
    </main>
  );
}

