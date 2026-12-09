import { AppIcon } from "@/components/ui/app-icon";

const content = {
  finance: {
    title: "Finance Management",
    description: "Manage accounts, invoices, payments and financial operations.",
    icon: "Wallet",
    items: ["Chart of Accounts", "Journal Entries", "Invoices", "Payments", "Financial Statements"]
  },
  procurement: {
    title: "Procurement Management",
    description: "Manage purchasing workflows and supplier transactions.",
    icon: "ShoppingCart",
    items: ["Purchase Requisitions", "Purchase Orders", "Goods Receipts", "Supplier Contracts"]
  },
  inventory: {
    title: "Inventory Management",
    description: "Monitor stock, warehouse operations and stock movement.",
    icon: "Boxes",
    items: ["Stock Overview", "Warehouses", "Stock Ledger", "Stock Transfers", "Reorder Management"]
  },
  sales: {
    title: "Sales Management",
    description: "Manage customer orders, invoices and sales operations.",
    icon: "ChartNoAxesCombined",
    items: ["Customers", "Sales Orders", "Customer Invoices", "Order Fulfilment"]
  },
  vendors: {
    title: "Vendor Management",
    description: "Maintain supplier records and monitor vendor relationships.",
    icon: "Building2",
    items: ["Vendor Directory", "Vendor Details", "Vendor Performance", "Vendor Documents"]
  },
  reports: {
    title: "Business Reports",
    description: "Review business performance and operational reporting.",
    icon: "FileBarChart",
    items: ["Financial Reports", "Procurement Reports", "Inventory Reports", "Sales Reports"]
  },
  approvals: {
    title: "Approval Center",
    description: "Review business requests requiring authorized approval.",
    icon: "ClipboardCheck",
    items: ["Purchase Approvals", "Payment Approvals", "Invoice Approvals", "Approval History"]
  },
  settings: {
    title: "ERP Settings",
    description: "Manage application preferences and administrative configuration.",
    icon: "Settings",
    items: ["Organization", "User Preferences", "Role Configuration", "System Preferences"]
  }
};

type ModuleKey = keyof typeof content;

export function ModulePage({ module }: { module: ModuleKey }) {
  const data = content[module];

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 inline-flex rounded-xl bg-indigo-50 p-3 text-indigo-600">
          <AppIcon name={data.icon} size={24} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{data.title}</h1>
        <p className="mt-2 text-sm text-slate-500">{data.description}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.items.map((item, index) => (
          <div key={item} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">{item}</span>
              <AppIcon name="ChevronRight" size={16} className="text-slate-400" />
            </div>
            <p className="mt-3 text-[11px] text-slate-400">
              Module component {String(index + 1).padStart(2, "0")}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-xs font-semibold text-amber-800">Implementation status</p>
        <p className="mt-1 text-xs leading-5 text-amber-700">
          Frontend module shell created. Persistent data and transaction processing are implemented in subsequent assessments.
        </p>
      </div>
    </div>
  );
}
