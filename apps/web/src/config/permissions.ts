import type { UserRole, NavigationItem } from "@/types";

export const DEFAULT_USER = {
  id: "usr-admin-001",
  name: "ERP Administrator",
  email: "admin@enterprisex.local",
  role: "ADMIN" as UserRole,
  department: "Administration",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "ERP Administrator",
  FINANCE_OFFICER: "Finance Officer",
  PROCUREMENT_OFFICER: "Procurement Officer",
  WAREHOUSE_OPERATOR: "Warehouse Operator",
  SALES_USER: "Sales User",
  DEPARTMENT_MANAGER: "Department Manager",
};

export const NAVIGATION: NavigationItem[] = [
  {
    label: "Overview",
    href: "/",
    icon: "LayoutDashboard",
    roles: ["ADMIN", "FINANCE_OFFICER", "PROCUREMENT_OFFICER", "WAREHOUSE_OPERATOR", "SALES_USER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Finance",
    href: "/finance",
    icon: "Wallet",
    roles: ["ADMIN", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Procurement",
    href: "/procurement",
    icon: "ShoppingCart",
    roles: ["ADMIN", "PROCUREMENT_OFFICER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Inventory",
    href: "/inventory",
    icon: "Boxes",
    roles: ["ADMIN", "WAREHOUSE_OPERATOR", "PROCUREMENT_OFFICER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Sales",
    href: "/sales",
    icon: "ChartNoAxesCombined",
    roles: ["ADMIN", "SALES_USER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Vendors",
    href: "/vendors",
    icon: "Building2",
    roles: ["ADMIN", "PROCUREMENT_OFFICER", "FINANCE_OFFICER"],
  },
  {
    label: "Reports",
    href: "/reports",
    icon: "FileBarChart",
    roles: ["ADMIN", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Approvals",
    href: "/approvals",
    icon: "ClipboardCheck",
    roles: ["ADMIN", "FINANCE_OFFICER", "PROCUREMENT_OFFICER", "DEPARTMENT_MANAGER"],
  },
  {
    label: "Settings",
    href: "/settings",
    icon: "Settings",
    roles: ["ADMIN"],
  },
];

export function getNavigationForRole(role: UserRole) {
  return NAVIGATION.filter((item) => item.roles.includes(role));
}

export function canAccessModule(role: UserRole, href: string) {
  const item = NAVIGATION.find((entry) => entry.href === href);
  return Boolean(item?.roles.includes(role));
}
