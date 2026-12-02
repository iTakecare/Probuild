/** Petites aides d'écran du module Finances. */
import { useCallback, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmtEur } from "@/lib/format";
import { num } from "./calc";

export const Money = ({ v, className }: { v: unknown; className?: string }) => <span className={cn("num whitespace-nowrap", className)}>{fmtEur(num(v))}</span>;

/** Exécute une écriture et garde l'erreur à afficher. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const act = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, act, clear: () => setError(null) };
}

export function download(name: string, content: string | Uint8Array, mime: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Ouvre un document imprimable dans un nouvel onglet (le PDF se fait par l'impression du navigateur). */
export function openPrintable(html: string) {
  const withPrint = html.replace("</body>", `<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},250)})</script></body>`);
  const url = URL.createObjectURL(new Blob([withPrint], { type: "text/html;charset=utf-8" }));
  const w = window.open(url, "_blank");
  if (!w) window.location.assign(url);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const Th = ({ children, right }: { children?: ReactNode; right?: boolean }) => <th className={cn("eyebrow whitespace-nowrap px-3 py-2.5 font-semibold", right ? "text-right" : "text-left")}>{children}</th>;
export const Td = ({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) => <td className={cn("px-3 py-2.5 align-top", right && "text-right", className)}>{children}</td>;
export const TableWrap = ({ children }: { children: ReactNode }) => (
  <div className="-mx-5 overflow-x-auto">
    <table className="w-full min-w-[640px] text-sm">{children}</table>
  </div>
);
export const numInput = (v: string) => (v.trim() === "" ? 0 : Number(v.replace(",", ".")) || 0);
