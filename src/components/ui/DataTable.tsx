"use client";

import React, { useState } from "react";
import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { clsx } from "clsx";
import Pagination from "./Pagination";

export interface Column<T> {
  key: string;
  label: string;
  sortable?: boolean;
  width?: string;
  render?: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  onRowClick?: (row: T) => void;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  onSort?: (key: string) => void;
  isLoading?: boolean;
  emptyMessage?: string;
  // Pagination
  page?: number;
  totalPages?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
}

export default function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  onRowClick,
  sortBy,
  sortOrder,
  onSort,
  isLoading = false,
  emptyMessage = "Aucune donnée",
  page,
  totalPages,
  totalCount,
  onPageChange,
}: DataTableProps<T>) {
  const renderSortIcon = (key: string) => {
    if (sortBy !== key) return <ChevronsUpDown className="w-3 h-3 text-slate-600" />;
    return sortOrder === "asc" ? (
      <ChevronUp className="w-3 h-3 text-accent-blue" />
    ) : (
      <ChevronDown className="w-3 h-3 text-accent-blue" />
    );
  };

  if (isLoading) {
    return (
      <div className="glass-card overflow-hidden">
        <div className="animate-pulse">
          <div className="h-12 bg-dashboard-cardHover border-b border-dashboard-border" />
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-14 border-b border-dashboard-border flex items-center px-6 gap-4">
              <div className="h-3 bg-dashboard-cardHover rounded w-1/4" />
              <div className="h-3 bg-dashboard-cardHover rounded w-1/3" />
              <div className="h-3 bg-dashboard-cardHover rounded w-1/5" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="glass-card overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-dashboard-border">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={clsx(
                    "text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider",
                    col.sortable && "cursor-pointer hover:text-slate-300 select-none"
                  )}
                  style={col.width ? { width: col.width } : undefined}
                  onClick={() => col.sortable && onSort?.(col.key)}
                >
                  <div className="flex items-center gap-1.5">
                    {col.label}
                    {col.sortable && renderSortIcon(col.key)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-12 text-center">
                  <p className="text-sm text-slate-500">{emptyMessage}</p>
                </td>
              </tr>
            ) : (
              data.map((row, idx) => (
                <tr
                  key={(row as Record<string, unknown>).id as string || idx}
                  className={clsx(
                    "table-row",
                    onRowClick && "cursor-pointer"
                  )}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col) => (
                    <td key={col.key} className="px-6 py-3">
                      {col.render
                        ? col.render(row)
                        : (
                          <span className="text-sm text-slate-300">
                            {String((row as Record<string, unknown>)[col.key] ?? "")}
                          </span>
                        )}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages && totalPages > 1 && page && onPageChange && (
        <div className="mt-4">
          <Pagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </div>
  );
}
