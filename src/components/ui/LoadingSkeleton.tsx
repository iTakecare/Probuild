"use client";

import React from "react";
import { clsx } from "clsx";

interface LoadingSkeletonProps {
  variant?: "card" | "table" | "list" | "detail" | "stats";
  count?: number;
  className?: string;
}

function SkeletonBox({ className }: { className?: string }) {
  return <div className={clsx("bg-dashboard-cardHover rounded animate-pulse", className)} />;
}

export default function LoadingSkeleton({ variant = "card", count = 1, className }: LoadingSkeletonProps) {
  if (variant === "stats") {
    return (
      <div className={clsx("grid grid-cols-4 gap-4", className)}>
        {[...Array(4)].map((_, i) => (
          <div key={i} className="glass-card p-5">
            <SkeletonBox className="h-4 w-24 mb-3" />
            <SkeletonBox className="h-8 w-32 mb-2" />
            <SkeletonBox className="h-3 w-16" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "table") {
    return (
      <div className={clsx("glass-card overflow-hidden", className)}>
        <div className="h-12 border-b border-dashboard-border flex items-center px-6 gap-8">
          {[...Array(5)].map((_, i) => (
            <SkeletonBox key={i} className="h-3 w-20" />
          ))}
        </div>
        {[...Array(count)].map((_, i) => (
          <div key={i} className="h-14 border-b border-dashboard-border flex items-center px-6 gap-8">
            <SkeletonBox className="h-3 w-32" />
            <SkeletonBox className="h-3 w-24" />
            <SkeletonBox className="h-3 w-20" />
            <SkeletonBox className="h-3 w-16" />
            <SkeletonBox className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div className={clsx("space-y-3", className)}>
        {[...Array(count)].map((_, i) => (
          <div key={i} className="glass-card p-4 flex items-center gap-4">
            <SkeletonBox className="w-10 h-10 rounded-xl flex-shrink-0" />
            <div className="flex-1">
              <SkeletonBox className="h-4 w-40 mb-2" />
              <SkeletonBox className="h-3 w-24" />
            </div>
            <SkeletonBox className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div className={clsx("space-y-6", className)}>
        <div className="glass-card p-6">
          <SkeletonBox className="h-6 w-48 mb-3" />
          <SkeletonBox className="h-4 w-32 mb-6" />
          <div className="grid grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i}>
                <SkeletonBox className="h-3 w-16 mb-2" />
                <SkeletonBox className="h-4 w-32" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("grid grid-cols-3 gap-4", className)}>
      {[...Array(count)].map((_, i) => (
        <div key={i} className="glass-card p-5">
          <SkeletonBox className="h-4 w-32 mb-3" />
          <SkeletonBox className="h-3 w-24 mb-4" />
          <SkeletonBox className="h-2 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}
