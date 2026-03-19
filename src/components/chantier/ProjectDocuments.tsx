"use client";

import React, { useMemo, useState } from "react";
import { FileText, Upload, ArrowUpRight, Trash2, Loader2, Search } from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import { useDocuments, useUploadDocument, useDeleteDocument } from "@/lib/hooks/useDocuments";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import { formatDate } from "@/lib/utils/format";

const categories: Array<{ id: string; label: string }> = [
  { id: "", label: "Toutes" },
  { id: "plan", label: "Plans" },
  { id: "devis", label: "Devis" },
  { id: "facture", label: "Factures" },
  { id: "rapport", label: "Rapports" },
  { id: "photo", label: "Photos" },
  { id: "nit", label: "NIT" },
  { id: "diu", label: "DIU" },
  { id: "cahier_charges", label: "Cahier des charges" },
  { id: "contrat", label: "Contrats" },
  { id: "autre", label: "Autres" },
];

export default function ProjectDocuments({ projectId }: { projectId: string }) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const { data: docsData, isLoading } = useDocuments({
    project_id: projectId,
    category: category || undefined,
    search: search || undefined,
    page: 1,
    limit: 50,
  });

  const upload = useUploadDocument();
  const del = useDeleteDocument();

  const docs = docsData?.data || [];

  const [uploadCategory, setUploadCategory] = useState("autre");

  const onUpload = async (file: File) => {
    try {
      await upload.mutateAsync({
        file,
        metadata: { project_id: projectId, category: uploadCategory },
      });
      toast.success("Document ajouté");
    } catch (e: any) {
      toast.error(e?.message || "Erreur upload");
    }
  };

  const onDelete = async (doc: any) => {
    if (!confirm("Supprimer ce document ?")) return;
    try {
      await del.mutateAsync({ id: doc.id, filePath: doc.file_path });
      toast.success("Supprimé");
    } catch (e: any) {
      toast.error(e?.message || "Erreur suppression");
    }
  };

  const busy = upload.isPending || del.isPending;

  const categoryLabel = useMemo(() => {
    const found = categories.find((c) => c.id === category);
    return found?.label || "Toutes";
  }, [category]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-white">Documents du chantier</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Filtre: <span className="text-slate-300 font-semibold">{categoryLabel}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="input-field text-xs"
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value)}
            disabled={busy}
            title="Catégorie du document uploadé"
          >
            {categories
              .filter((c) => c.id !== "")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
          </select>
          <label className="btn-primary text-sm cursor-pointer">
            {upload.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onUpload(f);
                e.currentTarget.value = "";
              }}
              disabled={busy}
            />
          </label>
        </div>
      </div>

      <div className="glass-card p-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Recherche</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="input-field w-full pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nom, description..."
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Catégorie</label>
            <select className="input-field w-full" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : docs.length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Aucun document</p>
          <p className="text-xs mt-1">Ajoutez des plans, devis, factures, PV, photos...</p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Document</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Catégorie</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Date</th>
                <th className="px-6 py-4"></th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d: any) => (
                <tr key={d.id} className="table-row group">
                  <td className="px-6 py-4">
                    <p className="text-sm font-medium text-white truncate">{d.name}</p>
                    {d.description && <p className="text-xs text-slate-600 truncate mt-0.5">{d.description}</p>}
                  </td>
                  <td className="px-6 py-4">
                    <span className={clsx("badge", "bg-slate-500/10 text-slate-300")}>{d.category || "autre"}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-slate-500">{d.created_at ? formatDate(d.created_at) : "—"}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {d.file_url && (
                        <a
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          href={d.file_url}
                          target="_blank"
                          rel="noreferrer"
                          title="Ouvrir"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                        onClick={() => void onDelete(d)}
                        disabled={busy}
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

