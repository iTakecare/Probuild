/**
 * Generic PDF template for BuildFlow reports (DIU, réception, métrés, auto reports).
 * Uses @react-pdf/renderer
 */
import React from "react";
import { Document, Page, View, Text, StyleSheet, Image } from "@react-pdf/renderer";
import { PDFHeader, PDFSubject, fmtDate, fmtDateLong, styles } from "./components";

const local = StyleSheet.create({
  sectionTitle: {
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    color: "#1e3a5f",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  paragraph: {
    fontSize: 9,
    color: "#1a1a1a",
    lineHeight: 1.45,
  },
  muted: {
    fontSize: 8,
    color: "#64748b",
  },
  card: {
    padding: 10,
    backgroundColor: "#f8fafc",
    borderRadius: 4,
    borderLeftWidth: 3,
    borderLeftColor: "#3b82f6",
    marginBottom: 12,
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  bullet: { fontSize: 9, lineHeight: 1.4, marginBottom: 2 },
  tableRow: { flexDirection: "row", paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: "#e2e8f0" },
  th: { fontSize: 7, fontFamily: "Helvetica-Bold", color: "#64748b", textTransform: "uppercase" },
  td: { fontSize: 8.5, color: "#111827" },
  signatureBox: {
    marginTop: 8,
    padding: 8,
    backgroundColor: "#ffffff",
    borderWidth: 0.5,
    borderColor: "#e2e8f0",
    borderRadius: 4,
  },
  signatureImage: { width: 220, height: 80, objectFit: "contain" },
});

function safeString(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function reportDocType(report: any) {
  const contentModule = report?.content?.module;
  if (contentModule === "diu") return "DIU";
  if (contentModule === "reception") return "PV Réception";
  if (contentModule === "metre_ia") return "Métré";
  return "Rapport";
}

export function ReportDocument({ report, company }: { report: any; company: any }) {
  const docType = reportDocType(report);
  const reference = `RPT-${String(report?.id || "").slice(0, 8) || "—"}`;
  const date = report?.created_at || new Date().toISOString();

  const content = report?.content || {};
  const contentModule = content?.module;

  return (
    <Document title={`${docType} ${reference}`} author={company?.name || "BuildFlow"} creator="BuildFlow SaaS">
      <Page size="A4" style={styles.page}>
        <PDFHeader company={company} docType={docType} reference={reference} date={date} />

        <PDFSubject subject={report?.title || docType} />

        {report?.project?.name ? (
          <View style={local.card}>
            <Text style={local.sectionTitle}>Chantier</Text>
            <Text style={local.paragraph}>{report.project.name}</Text>
            <Text style={local.muted}>
              {report.project.address ? `${report.project.address} • ` : ""}
              {report.project.city || ""}
            </Text>
            {(report.project.start_date || report.project.end_date) && (
              <Text style={local.muted}>
                {report.project.start_date ? fmtDate(report.project.start_date) : "—"} {"→"}{" "}
                {report.project.end_date ? fmtDate(report.project.end_date) : "—"}
              </Text>
            )}
          </View>
        ) : null}

        {/* Module-specific rendering */}
        {contentModule === "diu" && typeof content?.text === "string" ? (
          <>
            <Text style={local.sectionTitle}>DIU</Text>
            <Text style={local.paragraph}>{content.text}</Text>
            {Array.isArray(content?.included_documents) && content.included_documents.length > 0 ? (
              <View style={{ marginTop: 12 }}>
                <Text style={local.sectionTitle}>Documents inclus</Text>
                {content.included_documents.map((d: any, idx: number) => (
                  <Text key={idx} style={local.bullet}>
                    {`\u2022 ${(d?.category || "autre").toString().toUpperCase()} — ${d?.name || "Document"}`}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        ) : contentModule === "reception" ? (
          <>
            <Text style={local.sectionTitle}>Procès-verbal</Text>
            <View style={local.card}>
              <View style={local.row}>
                <Text style={local.muted}>Date PV</Text>
                <Text style={local.paragraph}>{content?.pv_date ? fmtDate(content.pv_date) : "—"}</Text>
              </View>
              <View style={[local.row, { marginTop: 4 }]}>
                <Text style={local.muted}>Signé par</Text>
                <Text style={local.paragraph}>{content?.signed_by || "—"}</Text>
              </View>
            </View>
            <Text style={local.sectionTitle}>Réserves</Text>
            {Array.isArray(content?.reserves) && content.reserves.length > 0 ? (
              content.reserves.map((r: any, idx: number) => (
                <Text key={idx} style={local.bullet}>
                  {`\u2022 [${String(r?.severity || "mineure").toUpperCase()}] ${r?.description || ""}${
                    r?.due_date ? ` (échéance: ${fmtDate(r.due_date)})` : ""
                  }`}
                </Text>
              ))
            ) : (
              <Text style={local.muted}>Aucune réserve.</Text>
            )}

            {typeof content?.signature_data_url === "string" && content.signature_data_url.length > 0 ? (
              <View style={{ marginTop: 12 }}>
                <Text style={local.sectionTitle}>Signature</Text>
                <View style={local.signatureBox}>
                  <Image src={content.signature_data_url} style={local.signatureImage} />
                  {content?.signed_at ? (
                    <Text style={[local.muted, { marginTop: 4 }]}>Signé le {fmtDateLong(content.signed_at)}</Text>
                  ) : null}
                </View>
              </View>
            ) : null}
          </>
        ) : contentModule === "metre_ia" && Array.isArray(content?.measures) ? (
          <>
            <Text style={local.sectionTitle}>Quantités</Text>
            <View style={{ borderWidth: 0.5, borderColor: "#e2e8f0", borderRadius: 4, overflow: "hidden" }}>
              <View style={[local.tableRow, { backgroundColor: "#f1f5f9", borderBottomWidth: 1 }]}>
                <Text style={[local.th, { width: "52%" }]}>Élément</Text>
                <Text style={[local.th, { width: "12%", textAlign: "right" }]}>Valeur</Text>
                <Text style={[local.th, { width: "12%", textAlign: "center" }]}>Unité</Text>
                <Text style={[local.th, { width: "24%", textAlign: "right" }]}>Arrondi</Text>
              </View>
              {content.measures.map((m: any, idx: number) => (
                <View key={idx} style={local.tableRow}>
                  <Text style={[local.td, { width: "52%" }]}>{m?.label || ""}</Text>
                  <Text style={[local.td, { width: "12%", textAlign: "right" }]}>{String(m?.value ?? "")}</Text>
                  <Text style={[local.td, { width: "12%", textAlign: "center" }]}>{String(m?.unit ?? "")}</Text>
                  <Text style={[local.td, { width: "24%", textAlign: "right" }]}>{String(m?.computed ?? "")}</Text>
                </View>
              ))}
            </View>
            {Array.isArray(content?.plans) && content.plans.length > 0 ? (
              <View style={{ marginTop: 12 }}>
                <Text style={local.sectionTitle}>Plans</Text>
                {content.plans.map((p: any, idx: number) => (
                  <Text key={idx} style={local.bullet}>
                    {`\u2022 ${p?.name || "Plan"}`}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Text style={local.sectionTitle}>Contenu</Text>
            <Text style={local.paragraph}>{safeString(content)}</Text>
          </>
        )}

        {/* Footer */}
        <View style={{ marginTop: 14 }}>
          <Text style={local.muted}>Généré le {fmtDateLong(date)} • BuildFlow</Text>
        </View>
      </Page>
    </Document>
  );
}
