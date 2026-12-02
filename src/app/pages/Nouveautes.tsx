import { t } from "@/i18n";
import { fmtDate } from "@/lib/format";
import { changelog } from "@/data/changelog";
import { Badge, Card, PageHeader } from "@/components/ui";

export function Nouveautes() {
  return (
    <>
      <PageHeader title={t("news.title")} subtitle={t("news.version", { version: __APP_VERSION__ })} />
      <div className="space-y-4">
        {changelog.map((entry) => (
          <Card
            key={entry.version}
            title={
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone={entry.version === __APP_VERSION__ ? "accent" : "neutral"}>v{entry.version}</Badge>
                {entry.title}
              </span>
            }
            actions={<span className="text-xs text-muted">{fmtDate(entry.date)}</span>}
          >
            <ul className="space-y-2 text-sm">
              {entry.items.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
