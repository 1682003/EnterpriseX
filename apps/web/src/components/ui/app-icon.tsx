"use client";

import {
  LayoutDashboard, Wallet, ShoppingCart, Boxes,
  ChartNoAxesCombined, Building2, FileBarChart,
  ClipboardCheck, Settings, Search, Bell, Menu,
  ArrowUpRight, CircleDollarSign, Package, Clock,
  Sparkles, Send, ChevronRight, ShieldCheck,
  Activity, Plus, type LucideIcon
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  LayoutDashboard, Wallet, ShoppingCart, Boxes,
  ChartNoAxesCombined, Building2, FileBarChart,
  ClipboardCheck, Settings, Search, Bell, Menu,
  ArrowUpRight, CircleDollarSign, Package, Clock,
  Sparkles, Send, ChevronRight, ShieldCheck,
  Activity, Plus
};

export function AppIcon({
  name,
  size = 20,
  className
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const Icon = icons[name] ?? Activity;
  return <Icon size={size} className={className} aria-hidden="true" />;
}
