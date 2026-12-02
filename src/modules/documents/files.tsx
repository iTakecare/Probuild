/** Fichiers du bucket « chantiers » : lien temporaire court et aperçu. Réutilisé par l'espace des intervenants. */
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, FileText } from "lucide-react";
import { fileUrl } from "@/lib/db";
import { t } from "@/i18n";
import { ErrorNote, Modal, Spinner } from "@/components/ui";
import { isImage, isPdf } from "./types";

/** Durée de vie des liens de fichier : 10 minutes. Le lien n'est délivré que si la base autorise la lecture. */
export const LINK_SECONDS = 600;

export const useSignedUrl = (path: string | null | undefined) =>
  useQuery({ queryKey: ["file_url", path], enabled: !!path, staleTime: (LINK_SECONDS - 120) * 1000, gcTime: (LINK_SECONDS - 60) * 1000, retry: false, queryFn: () => fileUrl(path!, LINK_SECONDS) });

export const fmtSize = (bytes: number | null | undefined) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
};

export function FilePreview({ file, onClose }: { file: { path: string; mime?: string; title: string } | null; onClose: () => void }) {
  const url = useSignedUrl(file?.path);
  const mime = file?.mime ?? "";
  return (
    <Modal
      open={!!file}
      onClose={onClose}
      title={file?.title ?? ""}
      wide
      footer={
        url.data && (
          <>
            <a className="btn-outline" href={url.data} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" />
              {t("documents.files.openTab")}
            </a>
            <a className="btn-accent" href={`${url.data}&download=`} rel="noopener noreferrer">
              <Download className="h-4 w-4" />
              {t("documents.files.download")}
            </a>
          </>
        )
      }
    >
      {file && url.isLoading && <Spinner />}
      <ErrorNote error={url.error ? new Error(t("documents.files.denied")) : null} />
      {file && url.data && isImage(mime, file.path) && <img src={url.data} alt={file.title} className="mx-auto max-h-[70vh] rounded-lg" />}
      {file && url.data && isPdf(mime, file.path) && <iframe src={url.data} title={file.title} className="h-[70vh] w-full rounded-lg border border-line" />}
      {file && url.data && !isImage(mime, file.path) && !isPdf(mime, file.path) && (
        <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted">
          <FileText className="h-8 w-8" />
          {t("documents.files.noPreview")}
        </div>
      )}
      <p className="mt-3 text-xs text-faint">{t("documents.files.linkNote")}</p>
    </Modal>
  );
}
