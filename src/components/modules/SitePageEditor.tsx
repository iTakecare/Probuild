"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Plus, Save, Loader2, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import Modal from "@/components/ui/Modal";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import { useAuth } from "@/lib/hooks/useAuth";
import { useWebsitePage, useUpdateWebsitePage } from "@/lib/hooks/useWebsite";
import WebsiteRenderer from "@/components/website/WebsiteRenderer";

type BlockType = "hero" | "text" | "features" | "gallery" | "contact";

type WebsiteBlock = {
  id: string;
  type: BlockType;
  data: Record<string, any>;
};

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `b_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}

function safeSlug(raw: string) {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeBlocks(input: any): WebsiteBlock[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((b) => {
      if (!b || typeof b !== "object") return null;
      if (!b.id || !b.type) return null;
      return { id: String(b.id), type: b.type as BlockType, data: (b as any).data || {} } as WebsiteBlock;
    })
    .filter(Boolean) as WebsiteBlock[];
}

const blockLabels: Record<BlockType, string> = {
  hero: "Hero",
  text: "Texte",
  features: "Services / Features",
  gallery: "Galerie",
  contact: "Contact",
};

export default function SitePageEditor({ pageId }: { pageId: string }) {
  const router = useRouter();
  const { companyId, company } = useAuth();
  const { data: page, isLoading } = useWebsitePage(pageId);
  const updatePage = useUpdateWebsitePage();

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<"brouillon" | "publiee">("brouillon");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDesc, setMetaDesc] = useState("");
  const [blocks, setBlocks] = useState<WebsiteBlock[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => blocks.find((b) => b.id === selectedId) || null, [blocks, selectedId]);

  const [showAdd, setShowAdd] = useState(false);
  const [addType, setAddType] = useState<BlockType>("hero");

  useEffect(() => {
    if (!page) return;
    const p = page as any;
    setTitle(p.title || "");
    setSlug(p.slug || "");
    setStatus((p.status || "brouillon") as any);
    setMetaTitle(p.meta_title || "");
    setMetaDesc(p.meta_description || "");
    const normalized = normalizeBlocks(p.content);
    setBlocks(normalized);
    setSelectedId(normalized[0]?.id || null);
  }, [page]);

  const isDirty = true; // simple editor; save is explicit

  const publicUrl = companyId && slug ? `/site/${companyId}/${slug}` : "";

  const addBlock = (type: BlockType) => {
    const id = newId();
    const defaults: Record<BlockType, Record<string, any>> = {
      hero: { title: company?.name || "", subtitle: "Construction, rénovation et suivi de chantier en Belgique.", cta_text: "Demander un devis", cta_href: "#contact" },
      text: { heading: "À propos", body: "Décrivez votre entreprise, votre zone d'intervention et vos spécialités." },
      features: { heading: "Nos services", items: [{ title: "Gros œuvre", description: "Structure, maçonnerie, fondations." }, { title: "Rénovation", description: "Rénovation complète, isolation, finitions." }] },
      gallery: { heading: "Réalisations", images: [{ url: "", caption: "" }] },
      contact: { heading: "Contact", description: "Parlez-nous de votre projet (délais, localisation, contraintes).", submit_label: "Envoyer" },
    };

    const block: WebsiteBlock = { id, type, data: defaults[type] || {} };
    setBlocks((prev) => [...prev, block]);
    setSelectedId(id);
    setShowAdd(false);
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = prev.slice();
      const [b] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, b);
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    if (!confirm("Supprimer ce bloc ?")) return;
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    setSelectedId((prev) => (prev === id ? null : prev));
  };

  const updateSelectedData = (patch: Record<string, any>) => {
    if (!selected) return;
    setBlocks((prev) => prev.map((b) => (b.id === selected.id ? { ...b, data: { ...(b.data || {}), ...patch } } : b)));
  };

  const save = async () => {
    if (!title.trim()) {
      toast.error("Titre requis");
      return;
    }
    if (!slug.trim()) {
      toast.error("Slug requis");
      return;
    }
    try {
      await updatePage.mutateAsync({
        id: pageId,
        data: {
          title: title.trim(),
          slug: safeSlug(slug),
          status,
          meta_title: metaTitle.trim() || null,
          meta_description: metaDesc.trim() || null,
          content: blocks as any,
        },
      });
      toast.success("Page enregistrée");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'enregistrement");
    }
  };

  if (isLoading) return <LoadingSkeleton variant="card" count={3} />;
  if (!page) {
    return (
      <div className="glass-card p-8 text-center text-slate-500">
        <p className="text-sm">Page introuvable</p>
        <button className="btn-primary mt-4" onClick={() => router.push("/site")}>Retour</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => router.push("/site")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour
        </button>
        <div className="flex items-center gap-2">
          {publicUrl && (
            <button className="btn-secondary text-sm" onClick={() => window.open(publicUrl, "_blank")}>
              <ExternalLink className="w-4 h-4" />
              Prévisualiser
            </button>
          )}
          <button className="btn-primary text-sm" onClick={() => void save()} disabled={updatePage.isPending || !isDirty}>
            {updatePage.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Enregistrer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Settings + blocks list */}
        <div className="xl:col-span-4 space-y-6">
          <div className="glass-card p-6">
            <p className="text-sm font-semibold text-white">Paramètres</p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre</label>
                <input className="input-field w-full" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Slug</label>
                <input className="input-field w-full" value={slug} onChange={(e) => setSlug(safeSlug(e.target.value))} />
                <p className="text-[11px] text-slate-600 mt-1">
                  URL: <span className="font-mono text-slate-400">{publicUrl || "—"}</span>
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-400 mb-1.5 block">Statut</label>
                  <select className="input-field w-full" value={status} onChange={(e) => setStatus(e.target.value as any)}>
                    <option value="brouillon">Brouillon</option>
                    <option value="publiee">Publiée</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    className="btn-secondary text-sm w-full"
                    onClick={() => setShowAdd(true)}
                  >
                    <Plus className="w-4 h-4" />
                    Ajouter un bloc
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Meta title (SEO)</label>
                <input className="input-field w-full" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="Optionnel" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Meta description (SEO)</label>
                <textarea className="input-field w-full resize-none" rows={3} value={metaDesc} onChange={(e) => setMetaDesc(e.target.value)} placeholder="Optionnel" />
              </div>
            </div>
          </div>

          <div className="glass-card overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
              <p className="text-sm font-semibold text-white">Blocs</p>
              <span className="text-xs text-slate-500">{blocks.length}</span>
            </div>

            {blocks.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                <p className="text-sm">Aucun bloc</p>
                <p className="text-xs mt-1">Ajoutez un Hero, du texte, une section contact...</p>
              </div>
            ) : (
              <div className="divide-y divide-dashboard-border">
                {blocks.map((b, idx) => (
                  <button
                    key={b.id}
                    onClick={() => setSelectedId(b.id)}
                    className={clsx(
                      "w-full text-left px-6 py-4 hover:bg-dashboard-cardHover transition-colors",
                      selectedId === b.id ? "bg-dashboard-cardHover" : ""
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{blockLabels[b.type]}</p>
                        <p className="text-[11px] text-slate-600 mt-1 truncate">
                          {b.type === "hero" ? (b.data?.title || "—") : b.type === "text" ? (b.data?.heading || "—") : b.type === "features" ? (b.data?.heading || "—") : b.type === "gallery" ? (b.data?.heading || "—") : "Formulaire"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          onClick={(e) => { e.stopPropagation(); moveBlock(b.id, -1); }}
                          disabled={idx === 0}
                          title="Monter"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          onClick={(e) => { e.stopPropagation(); moveBlock(b.id, 1); }}
                          disabled={idx === blocks.length - 1}
                          title="Descendre"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                          onClick={(e) => { e.stopPropagation(); removeBlock(b.id); }}
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Selected block editor */}
          <div className="glass-card p-6">
            <p className="text-sm font-semibold text-white">Édition du bloc</p>
            {!selected ? (
              <p className="text-xs text-slate-500 mt-3">Sélectionnez un bloc pour l&apos;éditer.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {selected.type === "hero" && (
                  <>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre</label>
                      <input className="input-field w-full" value={selected.data?.title || ""} onChange={(e) => updateSelectedData({ title: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Sous-titre</label>
                      <textarea className="input-field w-full resize-none" rows={3} value={selected.data?.subtitle || ""} onChange={(e) => updateSelectedData({ subtitle: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-slate-400 mb-1.5 block">CTA texte</label>
                        <input className="input-field w-full" value={selected.data?.cta_text || ""} onChange={(e) => updateSelectedData({ cta_text: e.target.value })} />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-400 mb-1.5 block">CTA lien</label>
                        <input className="input-field w-full" value={selected.data?.cta_href || ""} onChange={(e) => updateSelectedData({ cta_href: e.target.value })} placeholder="#contact ou /devis" />
                      </div>
                    </div>
                  </>
                )}

                {selected.type === "text" && (
                  <>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre (optionnel)</label>
                      <input className="input-field w-full" value={selected.data?.heading || ""} onChange={(e) => updateSelectedData({ heading: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Texte</label>
                      <textarea className="input-field w-full resize-none" rows={7} value={selected.data?.body || ""} onChange={(e) => updateSelectedData({ body: e.target.value })} />
                    </div>
                  </>
                )}

                {selected.type === "features" && (
                  <>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre</label>
                      <input className="input-field w-full" value={selected.data?.heading || ""} onChange={(e) => updateSelectedData({ heading: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-400">Items</p>
                      {(Array.isArray(selected.data?.items) ? selected.data.items : []).map((it: any, idx: number) => (
                        <div key={idx} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                          <input
                            className="input-field w-full text-xs"
                            value={it.title || ""}
                            onChange={(e) => {
                              const items = (Array.isArray(selected.data?.items) ? [...selected.data.items] : []);
                              items[idx] = { ...(items[idx] || {}), title: e.target.value };
                              updateSelectedData({ items });
                            }}
                            placeholder="Titre"
                          />
                          <textarea
                            className="input-field w-full text-xs resize-none mt-2"
                            rows={2}
                            value={it.description || ""}
                            onChange={(e) => {
                              const items = (Array.isArray(selected.data?.items) ? [...selected.data.items] : []);
                              items[idx] = { ...(items[idx] || {}), description: e.target.value };
                              updateSelectedData({ items });
                            }}
                            placeholder="Description"
                          />
                          <div className="flex justify-end mt-2">
                            <button
                              type="button"
                              className="text-xs text-slate-400 hover:text-red-400"
                              onClick={() => {
                                const items = (Array.isArray(selected.data?.items) ? [...selected.data.items] : []).filter((_: any, i: number) => i !== idx);
                                updateSelectedData({ items });
                              }}
                            >
                              Supprimer
                            </button>
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() => {
                          const items = Array.isArray(selected.data?.items) ? [...selected.data.items] : [];
                          items.push({ title: "", description: "" });
                          updateSelectedData({ items });
                        }}
                      >
                        <Plus className="w-4 h-4" />
                        Ajouter un item
                      </button>
                    </div>
                  </>
                )}

                {selected.type === "gallery" && (
                  <>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre</label>
                      <input className="input-field w-full" value={selected.data?.heading || ""} onChange={(e) => updateSelectedData({ heading: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-400">Images (URLs publiques)</p>
                      {(Array.isArray(selected.data?.images) ? selected.data.images : []).map((img: any, idx: number) => (
                        <div key={idx} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                          <input
                            className="input-field w-full text-xs"
                            value={img.url || ""}
                            onChange={(e) => {
                              const images = (Array.isArray(selected.data?.images) ? [...selected.data.images] : []);
                              images[idx] = { ...(images[idx] || {}), url: e.target.value };
                              updateSelectedData({ images });
                            }}
                            placeholder="https://..."
                          />
                          <input
                            className="input-field w-full text-xs mt-2"
                            value={img.caption || ""}
                            onChange={(e) => {
                              const images = (Array.isArray(selected.data?.images) ? [...selected.data.images] : []);
                              images[idx] = { ...(images[idx] || {}), caption: e.target.value };
                              updateSelectedData({ images });
                            }}
                            placeholder="Légende (optionnel)"
                          />
                          <div className="flex justify-end mt-2">
                            <button
                              type="button"
                              className="text-xs text-slate-400 hover:text-red-400"
                              onClick={() => {
                                const images = (Array.isArray(selected.data?.images) ? [...selected.data.images] : []).filter((_: any, i: number) => i !== idx);
                                updateSelectedData({ images });
                              }}
                            >
                              Supprimer
                            </button>
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() => {
                          const images = Array.isArray(selected.data?.images) ? [...selected.data.images] : [];
                          images.push({ url: "", caption: "" });
                          updateSelectedData({ images });
                        }}
                      >
                        <Plus className="w-4 h-4" />
                        Ajouter une image
                      </button>
                    </div>
                  </>
                )}

                {selected.type === "contact" && (
                  <>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre</label>
                      <input className="input-field w-full" value={selected.data?.heading || ""} onChange={(e) => updateSelectedData({ heading: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Description</label>
                      <textarea className="input-field w-full resize-none" rows={3} value={selected.data?.description || ""} onChange={(e) => updateSelectedData({ description: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-400 mb-1.5 block">Bouton</label>
                      <input className="input-field w-full" value={selected.data?.submit_label || ""} onChange={(e) => updateSelectedData({ submit_label: e.target.value })} />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Preview */}
        <div className="xl:col-span-8">
          <div className="glass-card overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
              <p className="text-sm font-semibold text-white">Prévisualisation</p>
              <p className="text-xs text-slate-500">Rendu public (blocs)</p>
            </div>
            <div className="bg-dashboard-bg p-3">
              <div className="rounded-2xl overflow-hidden border border-dashboard-border">
                <WebsiteRenderer
                  company={company || undefined}
                  companyId={companyId || ""}
                  pageSlug={slug || ""}
                  blocks={blocks}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Ajouter un bloc" size="md">
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Type</label>
            <select className="input-field w-full" value={addType} onChange={(e) => setAddType(e.target.value as BlockType)}>
              {Object.entries(blockLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary text-sm" onClick={() => setShowAdd(false)}>Annuler</button>
            <button className="btn-primary text-sm" onClick={() => addBlock(addType)}>
              <Plus className="w-4 h-4" />
              Ajouter
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
