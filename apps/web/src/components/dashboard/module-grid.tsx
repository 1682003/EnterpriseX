import Link from "next/link";
import { ERP_MODULES } from "@/config/modules";
import { AppIcon } from "@/components/ui/app-icon";

const moduleIcons: Record<string, string> = {
  finance: "Wallet",
  procurement: "ShoppingCart",
  inventory: "Boxes",
  sales: "ChartNoAxesCombined",
  vendors: "Building2",
  reports: "FileBarChart",
  approvals: "ClipboardCheck"
};

export function ModuleGrid() {
  return (
    <section>
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-slate-900">Business Modules</h2>
        <p className="mt-1 text-xs text-slate-400">Access enterprise operations</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ERP_MODULES.map(module => (
          <Link
            key={module.id}
            href={module.href}
            className="group rounded-xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                <AppIcon name={moduleIcons[module.id]} size={19} />
              </div>
              <AppIcon name="ArrowUpRight" size={16} className="text-slate-300 group-hover:text-indigo-600" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">{module.name}</h3>
            <p className="mt-1 min-h-10 text-xs leading-5 text-slate-500">{module.description}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600">
              Open module <AppIcon name="ChevronRight" size={13} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
