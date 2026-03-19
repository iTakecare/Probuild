"use client";

import React, { useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Printer, Copy, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { useReport } from "@/lib/hooks/useReports";
import { formatDate } from "@/lib/utils/format";

function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ReportDetailPage({ reportId }: { reportId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: report, isLoading } = useReport(reportId);

  const jsonText = useMemo(() => {
    if (!report) return "";
    try {
      return JSON.stringify((report as any).content || {}, null, 2);
    } catch {
      return String((report as any).content || "");
    }
  }, [report]);

  const autoPrint = searchParams.get("print") === "1";
  useEffect(() => {
    if (!autoPrint) return;
    // Allow the page to render before invoking print.
    const t = window.setTimeout(() => window.print(), 250);
    return () => window.clearTimeout(t);
  }, [autoPrint]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-accent-blue animate-spin" />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="glass-card p-8 text-center text-slate-500">
        <p className="text-sm">Rapport introuvable</p>
        <button className="btn-primary mt-4" onClick={() => router.push("/rapports")}>
          Retour aux rapports
        </button>
      </div>
    );
  }

  const r = report as any;
  const created = r.created_at ? formatDate(r.created_at) : "—";

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex items-center justify-between print:hidden">
        <button
          onClick={() => router.push("/rapports")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour
        </button>
        <div className="flex items-center gap-2">
          <button
            className="btn-secondary text-sm"
            onClick={() => {
              if (!jsonText) return;
              navigator.clipboard.writeText(jsonText);
              toast.success("Copié");
            }}
          >
            <Copy className="w-4 h-4" />
            Copier JSON
          </button>
          <button
            className="btn-secondary text-sm"
            onClick={() => downloadText(`rapport-${r.id}.json`, jsonText, "application/json;charset=utf-8")}
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
          <button className="btn-primary text-sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4" />
            Imprimer
          </button>
        </div>
      </div>

      <div className="glass-card p-6">
        <p className="text-xs text-slate-500">Type</p>
        <p className="text-lg font-bold text-white mt-1">{r.type}</p>
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span>Date: <span className="text-slate-300 font-semibold">{created}</span></span>
          {r.project?.name && (
            <span>Chantier: <span className="text-slate-300 font-semibold">{r.project.name}</span></span>
          )}
        </div>
        <p className="text-sm text-slate-300 mt-4">{r.title}</p>
      </div>

      <div className="glass-card p-6">
        <p className="text-sm font-semibold text-white">Contenu</p>
        <pre className="mt-3 whitespace-pre-wrap text-xs text-slate-200 leading-relaxed bg-dashboard-bg border border-dashboard-border rounded-xl p-4 overflow-auto">
          {jsonText || "{}"}
        </pre>
      </div>
    </div>
  );
}
