/** Choix de l'apparence : automatique, claire ou sombre. `compact` : trois icônes, pour le pied du menu. */
import { Monitor, Moon, Sun } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { THEMES, setTheme, useTheme, type Theme } from "@/lib/theme";

const ICON = { auto: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const theme = useTheme();
  return (
    <div role="radiogroup" aria-label={t("theme.title")} className={cn("inline-flex rounded-xl bg-surface-2 p-0.5", compact && "w-full")}>
      {THEMES.map((v) => {
        const Icon = ICON[v];
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={theme === v}
            title={t(`theme.${v}`)}
            aria-label={compact ? t(`theme.${v}`) : undefined}
            onClick={() => setTheme(v)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-[10px] text-sm font-medium transition-colors",
              compact ? "h-7 flex-1" : "h-9 px-3.5",
              theme === v ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            <Icon className="h-4 w-4" />
            {!compact && t(`theme.${v}`)}
          </button>
        );
      })}
    </div>
  );
}
