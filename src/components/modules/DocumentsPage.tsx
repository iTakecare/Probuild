"use client";

import React, { useState, useCallback } from "react";
import {
  FolderOpen,
  FileText,
  Image,
  File,
  Download,
  Eye,
  Upload,
  FolderPlus,
  Trash2,
} from "lucide-react";
import { clsx } from "clsx";
import { useDocuments, useFolderCounts, useUploadDocument, useCreateFolder, useDeleteDocument } from "@/lib/hooks/useDocuments";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatDate, formatFileSize } from "@/lib/utils/format";
import SearchInput from "@/components/ui/SearchInput";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";

const categoryConfig: Record<string, { name: string; color: string }> = {
  plan: { name: "Plans", color: "from-blue-500/10 to-blue-600/5" },
  devis: { name: "Devis", color: "from-purple-500/10 to-purple-600/5" },
  rapport: { name: "Rapports", color: "from-green-500/10 to-green-600/5" },
  photo: { name: "Photos", color: "from-orange-500/10 to-orange-600/5" },
  nit: { name: "NIT CSTC", color: "from-cyan-500/10 to-cyan-600/5" },
  autre: { name: "Autres", color: "from-slate-500/10 to-slate-600/5" },
};

const mimeTypeIcon = (mimeType: string | null) => {
  if (!mimeType) return { icon: File, color: "text-slate-400 bg-slate-500/10" };
  if (mimeType.includes("pdf")) return { icon: FileText, color: "text-red-400 bg-red-500/10" };
  if (mimeType.includes("image")) return { icon: Image, color: "text-green-400 bg-green-500/10" };
  if (mimeType.includes("word") || mimeType.includes("document")) return { icon: File, color: "text-blue-400 bg-blue-500/10" };
  return { icon: File, color: "text-slate-400 bg-slate-500/10" };
};

export default function DocumentsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const { data: docsData, isLoading } = useDocuments({
    search: search || undefined,
    category: categoryFilter || undefined,
    page,
    limit: 30,
  });

  const { data: folderCounts } = useFolderCounts();
  const uploadDocument = useUploadDocument();
  const createFolder = useCreateFolder();
  const deleteDoc = useDeleteDocument();

  const documents = docsData?.data || [];
  const totalPages = docsData?.totalPages || 1;
  const totalCount = docsData?.count || 0;

  const handleFileUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || !files.length) return;

      for (let i = 0; i < files.length; i++) {
        await uploadDocument.mutateAsync({
          file: files[i],
          metadata: {
            category: categoryFilter || undefined,
            uploaded_by: user?.id,
          },
        });
      }
      setShowUploadModal(false);
    },
    [uploadDocument, categoryFilter, user?.id]
  );

  const handleCreateFolder = () => {
    if (!newFolderName.trim()) return;
    createFolder.mutate(
      { name: newFolderName.trim() },
      {
        onSuccess: () => {
          setNewFolderName("");
          setShowFolderModal(false);
        },
      }
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Quick Category Folders */}
      <div className="grid grid-cols-6 gap-3">
        {Object.entries(categoryConfig).map(([key, config]) => (
          <div
            key={key}
            onClick={() => { setCategoryFilter(categoryFilter === key ? "" : key); setPage(1); }}
            className={clsx(
              "glass-card p-4 cursor-pointer hover:bg-dashboard-cardHover transition-all group",
              categoryFilter === key && "ring-1 ring-accent-blue"
            )}
          >
            <div className={clsx("w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center mb-3", config.color)}>
              <FolderOpen className="w-5 h-5 text-slate-300" />
            </div>
            <p className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors">
              {config.name}
            </p>
            <p className="text-xs text-slate-500">
              {folderCounts?.[key] ?? 0} éléments
            </p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        <SearchInput
          value={search}
          onChange={(val) => { setSearch(val); setPage(1); }}
          placeholder="Rechercher un document..."
          className="w-72"
        />
        <div className="flex items-center gap-3">
          <button className="btn-secondary" onClick={() => setShowFolderModal(true)}>
            <FolderPlus className="w-4 h-4" />
            Nouveau dossier
          </button>
          <button className="btn-primary" onClick={() => setShowUploadModal(true)}>
            <Upload className="w-4 h-4" />
            Importer
          </button>
        </div>
      </div>

      {/* Documents Table */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={8} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aucun document"
          description={search ? "Aucun document ne correspond à votre recherche." : "Importez votre premier document pour commencer."}
          action={
            !search
              ? { label: "Importer", onClick: () => setShowUploadModal(true), icon: Upload }
              : undefined
          }
        />
      ) : (
        <>
          <div className="glass-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Nom</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Catégorie</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Taille</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc: any) => {
                  const { icon: Icon, color } = mimeTypeIcon(doc.mime_type);
                  return (
                    <tr key={doc.id} className="table-row group cursor-pointer">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={clsx("w-9 h-9 rounded-lg flex items-center justify-center", color)}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors">
                            {doc.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-400 capitalize">
                          {categoryConfig[doc.category]?.name || doc.category || "Autre"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-500">
                          {doc.file_size ? formatFileSize(doc.file_size) : "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-500">
                          {doc.created_at ? formatDate(doc.created_at) : "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {doc.file_url && (
                            <a
                              href={doc.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Eye className="w-4 h-4" />
                            </a>
                          )}
                          {doc.file_url && (
                            <a
                              href={doc.file_url}
                              download
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm("Supprimer ce document ?")) {
                                deleteDoc.mutate({ id: doc.id, filePath: doc.file_path });
                              }
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              totalCount={totalCount}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      {/* Upload Modal */}
      <Modal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        title="Importer des documents"
        size="md"
      >
        <div className="p-6">
          <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-dashboard-border rounded-xl cursor-pointer hover:border-accent-blue/50 hover:bg-dashboard-card/50 transition-all">
            <Upload className="w-10 h-10 text-slate-500 mb-3" />
            <p className="text-sm text-slate-400 mb-1">Cliquez ou glissez vos fichiers ici</p>
            <p className="text-xs text-slate-600">PDF, images, documents — max 50 MB</p>
            <input
              type="file"
              className="hidden"
              multiple
              onChange={handleFileUpload}
            />
          </label>
          {uploadDocument.isPending && (
            <div className="mt-4 text-center text-sm text-accent-blue">
              Upload en cours...
            </div>
          )}
        </div>
      </Modal>

      {/* Create Folder Modal */}
      <Modal
        isOpen={showFolderModal}
        onClose={() => setShowFolderModal(false)}
        title="Nouveau dossier"
        size="sm"
      >
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Nom du dossier</label>
            <input
              type="text"
              className="input-field"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Ex: Plans architecturaux"
              onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
            />
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setShowFolderModal(false)}>
              Annuler
            </button>
            <button
              className="btn-primary"
              onClick={handleCreateFolder}
              disabled={!newFolderName.trim() || createFolder.isPending}
            >
              {createFolder.isPending ? "Création..." : "Créer"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
