"use client";

import React from "react";
import { clsx } from "clsx";

interface Tab {
  id: string;
  label: string;
  icon?: React.ElementType;
  badge?: number;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
}

export default function Tabs({ tabs, activeTab, onChange, className }: TabsProps) {
  return (
    <div className={clsx("flex items-center gap-1 p-1 bg-dashboard-card rounded-xl border border-dashboard-border", className)}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={clsx(
            "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
            activeTab === tab.id
              ? "bg-accent-blue/10 text-accent-blue border border-accent-blue/20"
              : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover border border-transparent"
          )}
        >
          {tab.icon && <tab.icon className="w-3.5 h-3.5" />}
          {tab.label}
          {tab.badge !== undefined && (
            <span
              className={clsx(
                "text-[10px] font-bold px-1.5 py-0.5 rounded-full",
                activeTab === tab.id ? "bg-accent-blue/20 text-accent-blue" : "bg-dashboard-cardHover text-slate-500"
              )}
            >
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
