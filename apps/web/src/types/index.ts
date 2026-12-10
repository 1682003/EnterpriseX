export type UserRole =
  | "ADMIN"
  | "FINANCE_OFFICER"
  | "PROCUREMENT_OFFICER"
  | "WAREHOUSE_OPERATOR"
  | "SALES_USER"
  | "DEPARTMENT_MANAGER";

export interface NavigationItem {
  label: string;
  href: string;
  icon: string;
  roles: UserRole[];
}

export type ERPModuleId =
  | "finance"
  | "procurement"
  | "inventory"
  | "sales"
  | "vendors"
  | "reports"
  | "approvals"
  | "integrations";

export interface ERPModule {
  id: ERPModuleId;
  name: string;
  description: string;
  href: string;
  status: "active" | "inactive" | "maintenance";
}


