import type { ERPModule } from "@/types";

export const ERP_MODULES: ERPModule[] = [
  { id: "finance", name: "Finance", description: "Accounts, invoices, payments and financial reporting.", href: "/finance", status: "active" },
  { id: "procurement", name: "Procurement", description: "Purchase requisitions, purchase orders and goods receipts.", href: "/procurement", status: "active" },
  { id: "inventory", name: "Inventory", description: "Stock levels, warehouses and stock movement.", href: "/inventory", status: "active" },
  { id: "sales", name: "Sales", description: "Sales orders, customer invoices and order tracking.", href: "/sales", status: "active" },
  { id: "vendors", name: "Vendors", description: "Vendor directory and supplier relationship management.", href: "/vendors", status: "active" },
  { id: "reports", name: "Reports", description: "Business performance and operational analytics.", href: "/reports", status: "active" },
  { id: "approvals", name: "Approvals", description: "Review and approve business transactions.", href: "/approvals", status: "active" },
  { id: "integrations", name: "Integrations", description: "Email, document storage, vendor sync, accounting exports and webhooks.", href: "/integrations", status: "active" }
];
