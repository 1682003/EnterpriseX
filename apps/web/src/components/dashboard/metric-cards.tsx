import { AppIcon } from "@/components/ui/app-icon";

const metrics = [
  { label: "Total Revenue", value: "₹48.2L", change: "+12.8%", icon: "CircleDollarSign", color: "bg-emerald-50 text-emerald-600", description: "Compared to last month" },
  { label: "Purchase Orders", value: "128", change: "+8.2%", icon: "ShoppingCart", color: "bg-blue-50 text-blue-600", description: "Across all departments" },
  { label: "Inventory Items", value: "2,840", change: "+3.1%", icon: "Package", color: "bg-violet-50 text-violet-600", description: "Tracked stock items" },
  { label: "Pending Approvals", value: "18", change: "-4.5%", icon: "Clock", color: "bg-amber-50 text-amber-600", description: "Require attention" }
];

export function MetricCards() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(metric => (
        <article key={metric.label} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">{metric.label}</p>
              <p className="mt-3 text-2xl font-bold text-slate-900">{metric.value}</p>
            </div>
            <div className={`rounded-xl p-2.5 ${metric.color}`}>
              <AppIcon name={metric.icon} size={20} />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <span className="text-xs font-semibold text-emerald-600">{metric.change}</span>
            <span className="text-xs text-slate-400">{metric.description}</span>
          </div>
        </article>
      ))}
    </div>
  );
}
