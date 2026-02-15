"use client";

import React from "react";
import { clsx } from "clsx";
import { TrendingUp, TrendingDown } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  changeType: "up" | "down" | "neutral";
  icon: React.ElementType;
  color: "blue" | "green" | "purple" | "orange" | "red" | "cyan";
  subtitle?: string;
}

const colorMap = {
  blue: {
    bg: "from-blue-500/10 to-blue-600/5",
    icon: "bg-blue-500/10 text-blue-400",
    glow: "group-hover:shadow-blue-500/10",
    border: "border-blue-500/10",
  },
  green: {
    bg: "from-green-500/10 to-green-600/5",
    icon: "bg-green-500/10 text-green-400",
    glow: "group-hover:shadow-green-500/10",
    border: "border-green-500/10",
  },
  purple: {
    bg: "from-purple-500/10 to-purple-600/5",
    icon: "bg-purple-500/10 text-purple-400",
    glow: "group-hover:shadow-purple-500/10",
    border: "border-purple-500/10",
  },
  orange: {
    bg: "from-orange-500/10 to-orange-600/5",
    icon: "bg-orange-500/10 text-orange-400",
    glow: "group-hover:shadow-orange-500/10",
    border: "border-orange-500/10",
  },
  red: {
    bg: "from-red-500/10 to-red-600/5",
    icon: "bg-red-500/10 text-red-400",
    glow: "group-hover:shadow-red-500/10",
    border: "border-red-500/10",
  },
  cyan: {
    bg: "from-cyan-500/10 to-cyan-600/5",
    icon: "bg-cyan-500/10 text-cyan-400",
    glow: "group-hover:shadow-cyan-500/10",
    border: "border-cyan-500/10",
  },
};

export default function StatCard({
  title,
  value,
  change,
  changeType,
  icon: Icon,
  color,
  subtitle,
}: StatCardProps) {
  const colors = colorMap[color];

  return (
    <div
      className={clsx(
        "stat-card group hover:shadow-xl transition-all duration-300",
        colors.glow
      )}
    >
      {/* Gradient Background */}
      <div
        className={clsx(
          "absolute inset-0 bg-gradient-to-br opacity-50 rounded-2xl",
          colors.bg
        )}
      />

      <div className="relative z-10">
        <div className="flex items-start justify-between mb-4">
          <div
            className={clsx(
              "w-11 h-11 rounded-xl flex items-center justify-center",
              colors.icon
            )}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div
            className={clsx(
              "flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg",
              changeType === "up"
                ? "text-green-400 bg-green-400/10"
                : changeType === "down"
                ? "text-red-400 bg-red-400/10"
                : "text-slate-400 bg-slate-400/10"
            )}
          >
            {changeType === "up" ? (
              <TrendingUp className="w-3 h-3" />
            ) : changeType === "down" ? (
              <TrendingDown className="w-3 h-3" />
            ) : null}
            {change}
          </div>
        </div>

        <div>
          <p className="text-2xl font-bold text-white mb-0.5">{value}</p>
          <p className="text-xs text-slate-500 font-medium">{title}</p>
          {subtitle && (
            <p className="text-[10px] text-slate-600 mt-1">{subtitle}</p>
          )}
        </div>
      </div>
    </div>
  );
}
