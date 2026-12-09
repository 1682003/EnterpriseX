import { MetricCards } from "@/components/dashboard/metric-cards";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { ModuleGrid } from "@/components/dashboard/module-grid";
import { AIAssistantPanel } from "@/components/ai/assistant-panel";
import { AppIcon } from "@/components/ui/app-icon";

export default function DashboardPage() {
  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-slate-400">Enterprise workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Enterprise Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor business operations from one workspace.
          </p>
        </div>

        <button className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700">
          <AppIcon name="Plus" size={16} />
          Create transaction
        </button>
      </section>

      <MetricCards />

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <RecentTransactions />
        <AIAssistantPanel />
      </div>

      <ModuleGrid />

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
            <AppIcon name="Activity" size={18} />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-800">System workspace</p>
            <p className="mt-1 text-[10px] text-slate-400">Frontend demonstration environment</p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-semibold text-emerald-700">
          Frontend running
        </span>
      </section>
    </div>
  );
}
