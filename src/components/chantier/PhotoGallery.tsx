"use client";

import React, { useMemo, useState } from "react";
import { Image as ImageIcon, Upload, ArrowUpRight, Trash2, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { useDocuments, useUploadDocument, useDeleteDocument } from "@/lib/hooks/useDocuments";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import Modal from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils/format";

export default function PhotoGallery({ projectId }: { projectId: string }) {
  const { data: photosData, isLoading } = useDocuments({
    project_id: projectId,
    category: "photo",
    page: 1,
    limit: 60,
  });
  const upload = useUploadDocument();
  const del = useDeleteDocument();

  const photos = photosData?.data || [];

  const [selected, setSelected] = useState<any | null>(null);

  const onUpload = async (file: File) => {
    try {
      await upload.mutateAsync({
        file,
        metadata: { project_id: projectId, category: "photo" },
      });
      toast.success("Photo ajoutée");
    } catch (e: any) {
      toast.error(e?.message || "Erreur upload");
    }
  };

  const onDelete = async (doc: any) => {
    if (!confirm("Supprimer cette photo ?")) return;
    try {
      await del.mutateAsync({ id: doc.id, filePath: doc.file_path });
      toast.success("Supprimée");
      if (selected?.id === doc.id) setSelected(null);
    } catch (e: any) {
      toast.error(e?.message || "Erreur suppression");
    }
  };

  const busy = upload.isPending || del.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-white">Photos chantier</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Les photos sont des documents de catégorie <span className="font-mono">photo</span>.
          </p>
        </div>
        <label className="btn-primary text-sm cursor-pointer">
          {upload.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Ajouter
          <input
            type="file"
            accept="image/*"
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

      {isLoading ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : photos.length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <ImageIcon className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Aucune photo pour ce chantier</p>
          <p className="text-xs mt-1">Ajoutez des photos pour alimenter le portail client et les rapports.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {photos.map((p: any) => (
            <div
              key={p.id}
              className="group rounded-xl overflow-hidden border border-dashboard-border bg-dashboard-card hover:bg-dashboard-cardHover transition-colors"
            >
              <button
                className="w-full text-left"
                onClick={() => setSelected(p)}
                title="Ouvrir"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.file_url || ""}
                  alt={p.name || "Photo"}
                  className="w-full h-40 object-cover bg-dashboard-bg"
                  loading="lazy"
                />
              </button>
              <div className="p-3">
                <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                <p className="text-[10px] text-slate-600 mt-1">{p.created_at ? formatDate(p.created_at) : ""}</p>
                <div className="mt-2 flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {p.file_url && (
                    <a
                      className="p-1.5 rounded-lg hover:bg-dashboard-bg text-slate-400 hover:text-white"
                      href={p.file_url}
                      target="_blank"
                      rel="noreferrer"
                      title="Ouvrir dans un nouvel onglet"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    className="p-1.5 rounded-lg hover:bg-dashboard-bg text-slate-400 hover:text-red-400"
                    onClick={() => void onDelete(p)}
                    title="Supprimer"
                    disabled={busy}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected?.name || "Photo"} size="xl">
        <div className="p-4">
          {selected?.file_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selected.file_url}
              alt={selected.name || "Photo"}
              className="w-full max-h-[70vh] object-contain bg-dashboard-bg rounded-xl border border-dashboard-border"
            />
          ) : (
            <div className="p-10 text-center text-slate-500">Image indisponible</div>
          )}
          <div className="flex items-center justify-between mt-3">
            <p className="text-xs text-slate-500">
              {selected?.created_at ? `Ajoutée le ${formatDate(selected.created_at)}` : ""}
            </p>
            <div className="flex items-center gap-2">
              {selected?.file_url && (
                <a className="btn-secondary text-xs" href={selected.file_url} target="_blank" rel="noreferrer">
                  Ouvrir <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
              {selected && (
                <button className="btn-secondary text-xs text-red-300 border-red-500/20 hover:border-red-500/40" onClick={() => void onDelete(selected)} disabled={busy}>
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer
                </button>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

