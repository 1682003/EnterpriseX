"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAVIGATION, ROLE_LABELS, DEFAULT_USER } from "@/config/permissions";
import { AppIcon } from "@/components/ui/app-icon";
import type { UserRole } from "@/types";

export function Sidebar({
  role = DEFAULT_USER.role,
  mobileOpen = false,
  onClose
}: {
  role?: UserRole;
  mobileOpen?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const navigation = NAVIGATION.filter(item => item.roles.includes(role));

  return (
    <>
      {mobileOpen && (
        <button
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      }`}>
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
            EX
          </div>
          <div>
            <p className="text-base font-bold text-slate-900">EnterpriseX</p>
            <p className="text-[10px] uppercase tracking-widest text-slate-400">Enterprise ERP</p>
          </div>
        </div>

        <div className="px-4 pt-6">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Workspace
          </p>

          <nav className="mt-3 space-y-1">
            {navigation.map(item => {
              const active = pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <AppIcon name={item.icon} size={18} />
                  {item.label}
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-600" />}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-2">
              <AppIcon name="ShieldCheck" size={17} className="text-emerald-600" />
              <span className="text-xs font-semibold text-slate-700">Access profile</span>
            </div>
            <p className="mt-2 text-xs text-slate-500">{ROLE_LABELS[role]}</p>
            <p className="mt-1 text-[10px] text-slate-400">Demo interface role</p>
          </div>
        </div>
      </aside>
    </>
  );
}
