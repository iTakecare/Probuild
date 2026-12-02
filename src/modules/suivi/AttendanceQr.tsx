/**
 * QR code de pointage du chantier (§ 5.5) : à imprimer et à afficher sur place. Le scanner avec l'appareil photo
 * d'un téléphone ouvre la page de pointage. Le QR est dessiné dans le navigateur (aucun service externe).
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, MapPin, Printer, RefreshCw } from "lucide-react";
import type { Project } from "@/domain/types";
import { useCurrentOrg } from "@/app/org";
import { ErrorNote, Modal, Spinner } from "@/components/ui";
import { t } from "@/i18n";
import { useAttendanceQr, useRenewAttendanceQr, useSetSitePosition, useSitePosition } from "./api";
import { buildAttendancePoster, printHtml } from "./print";

/** Lien que porte le QR code. */
export const punchUrl = (code: string) => `${window.location.origin}/pointage/${code}`;

/** QR code en SVG (correction d'erreur moyenne : lisible même sur une affiche un peu abîmée). */
async function qrSvg(text: string): Promise<string> {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ scalable: true, margin: 2 });
}

export function AttendanceQr({ project, onClose }: { project: Project; onClose: () => void }) {
  const org = useCurrentOrg();
  const codeQ = useAttendanceQr(project.id, true);
  const renew = useRenewAttendanceQr(project.id);
  const positionQ = useSitePosition(project.id);
  const setPosition = useSetSitePosition(project.id);
  const [copied, setCopied] = useState(false);
  const url = codeQ.data ? punchUrl(codeQ.data) : "";
  const svgQ = useQuery({ queryKey: ["attendance_qr_svg", url], enabled: !!url, staleTime: Infinity, queryFn: () => qrSvg(url) });
  const hasPosition = positionQ.data?.latitude != null && positionQ.data?.longitude != null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("suivi.attendance.qr.copy"), url);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("suivi.attendance.qr.title")}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.close")}
          </button>
          <button type="button" className="btn-primary" disabled={!svgQ.data} onClick={() => svgQ.data && printHtml(buildAttendancePoster({ org, project, url, qrSvg: svgQ.data }))}>
            <Printer className="h-4 w-4" />
            {t("suivi.attendance.qr.print")}
          </button>
        </>
      }
    >
      <p className="text-sm text-muted">{t("suivi.attendance.qr.intro")}</p>
      {(codeQ.isLoading || svgQ.isLoading) && <Spinner />}
      {(codeQ.error || svgQ.error || renew.error || setPosition.error) && (
        <div className="mt-3">
          <ErrorNote error={codeQ.error ?? svgQ.error ?? renew.error ?? setPosition.error} />
        </div>
      )}
      {svgQ.data && (
        <>
          {/* Le SVG vient de la bibliothèque de QR code, à partir du seul lien de pointage. */}
          <div className="mx-auto mt-4 w-56 rounded-2xl border border-line bg-white p-3" dangerouslySetInnerHTML={{ __html: svgQ.data }} aria-label={t("suivi.attendance.qr.title")} role="img" />
          <p className="mt-3 break-all text-center text-xs text-muted">{url}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-outline h-9 text-xs" onClick={() => void copy()}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? t("suivi.attendance.qr.copied") : t("suivi.attendance.qr.copy")}
            </button>
            <button type="button" className="btn-outline h-9 text-xs" disabled={renew.isPending} onClick={() => window.confirm(t("suivi.attendance.qr.renewConfirm")) && renew.mutate()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t("suivi.attendance.qr.renew")}
            </button>
          </div>
        </>
      )}
      <div className="mt-5 rounded-xl bg-surface-2 px-3 py-3 text-sm">
        <div className="flex items-center gap-1.5 font-medium">
          <MapPin className="h-4 w-4" />
          {t("suivi.attendance.qr.positionTitle")}
        </div>
        <p className="mt-1 text-xs text-muted">{hasPosition ? t("suivi.attendance.qr.positionSet") : t("suivi.attendance.qr.positionMissing")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn-outline h-9 text-xs" disabled={setPosition.isPending} onClick={() => setPosition.mutate(false)}>
            {hasPosition ? t("suivi.attendance.qr.positionUpdate") : t("suivi.attendance.qr.positionUse")}
          </button>
          {hasPosition && (
            <button type="button" className="btn-ghost h-9 text-xs" disabled={setPosition.isPending} onClick={() => setPosition.mutate(true)}>
              {t("suivi.attendance.qr.positionClear")}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
