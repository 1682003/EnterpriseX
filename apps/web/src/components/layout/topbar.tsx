"use client";

import { useState } from "react";
import { AppIcon } from "@/components/ui/app-icon";
import { DEFAULT_USER } from "@/config/permissions";

export function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const [query, setQuery] = useState("");

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation"
        >
          <AppIcon name="Menu" />
        </button>

        <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:flex">
          <AppIcon name="Search" size={16} className="text-slate-400" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search ERP..."
            className="w-44 bg-transparent text-sm outline-none"
            aria-label="Search ERP"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Notifications">
          <AppIcon name="Bell" size={19} />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
        </button>

        <div className="flex h-8 w-px bg-slate-200" />

        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
            EX
          </div>
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-slate-800">{DEFAULT_USER.name}</p>
            <p className="text-[10px] text-slate-400">{DEFAULT_USER.department}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
