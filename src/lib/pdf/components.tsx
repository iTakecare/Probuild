/**
 * Shared PDF components for BuildFlow
 * Uses @react-pdf/renderer
 */
import React from "react";
import {
  Document,
  Page,
  View,
  Text,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";

// ─── Color Palette ─────────────────────────────
const colors = {
  primary: "#1e3a5f",
  secondary: "#2d5986",
  accent: "#3b82f6",
  text: "#1a1a1a",
  textLight: "#64748b",
  textMuted: "#94a3b8",
  border: "#e2e8f0",
  borderLight: "#f1f5f9",
  background: "#f8fafc",
  white: "#ffffff",
  success: "#22c55e",
  warning: "#f59e0b",
  danger: "#ef4444",
};

// ─── Styles ─────────────────────────────────────
export const styles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: colors.text,
    paddingTop: 30,
    paddingBottom: 60,
    paddingHorizontal: 40,
  },
  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 30,
    paddingBottom: 20,
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    alignItems: "flex-end",
    justifyContent: "flex-start",
  },
  companyName: {
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    color: colors.primary,
    marginBottom: 4,
  },
  companyDetail: {
    fontSize: 8,
    color: colors.textLight,
    marginBottom: 1.5,
  },
  // Document title
  docTitle: {
    fontSize: 22,
    fontFamily: "Helvetica-Bold",
    color: colors.primary,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  docReference: {
    fontSize: 10,
    color: colors.accent,
    fontFamily: "Helvetica-Bold",
    marginTop: 4,
  },
  docDate: {
    fontSize: 8,
    color: colors.textLight,
    marginTop: 2,
  },
  // Info blocks
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 25,
    gap: 20,
  },
  infoBlock: {
    flex: 1,
    padding: 12,
    backgroundColor: colors.background,
    borderRadius: 4,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
  },
  infoBlockTitle: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  infoBlockText: {
    fontSize: 9,
    color: colors.text,
    marginBottom: 2,
  },
  infoBlockTextBold: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: colors.text,
    marginBottom: 3,
  },
  infoBlockTextSmall: {
    fontSize: 8,
    color: colors.textLight,
    marginBottom: 1,
  },
  // Subject
  subjectBox: {
    marginBottom: 20,
    padding: 10,
    backgroundColor: colors.primary,
    borderRadius: 4,
  },
  subjectLabel: {
    fontSize: 7,
    color: "#94b8d8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  subjectText: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: colors.white,
  },
  // Table
  table: {
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: colors.primary,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  tableHeaderText: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: colors.white,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.borderLight,
  },
  tableRowAlt: {
    backgroundColor: "#fafbfc",
  },
  tableRowCategory: {
    backgroundColor: colors.background,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },
  tableCategoryText: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: colors.secondary,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  tableCell: {
    fontSize: 8.5,
    color: colors.text,
  },
  tableCellSmall: {
    fontSize: 7.5,
    color: colors.textLight,
  },
  // Column widths
  colPos: { width: "5%" },
  colDesc: { width: "40%" },
  colQty: { width: "10%", textAlign: "center" as const },
  colUnit: { width: "10%", textAlign: "center" as const },
  colPrice: { width: "17.5%", textAlign: "right" as const },
  colTotal: { width: "17.5%", textAlign: "right" as const },
  // Totals
  totalsContainer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 20,
  },
  totalsBox: {
    width: 250,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  totalRowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: colors.borderLight,
  },
  totalLabel: {
    fontSize: 8.5,
    color: colors.textLight,
  },
  totalValue: {
    fontSize: 8.5,
    color: colors.text,
    fontFamily: "Helvetica-Bold",
  },
  totalRowGrand: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: colors.primary,
    borderRadius: 4,
    marginTop: 4,
  },
  totalLabelGrand: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: colors.white,
  },
  totalValueGrand: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: colors.white,
  },
  // Notes & conditions
  notesSection: {
    marginTop: 10,
    marginBottom: 20,
  },
  notesTitle: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: colors.primary,
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  notesText: {
    fontSize: 8,
    color: colors.textLight,
    lineHeight: 1.5,
  },
  // Footer
  footer: {
    position: "absolute",
    bottom: 20,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerText: {
    fontSize: 7,
    color: colors.textMuted,
  },
  footerPage: {
    fontSize: 7,
    color: colors.textMuted,
  },
  // Badge / status
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  // Structured communication
  commBox: {
    padding: 12,
    backgroundColor: colors.background,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.accent,
    marginBottom: 20,
    alignItems: "center",
  },
  commLabel: {
    fontSize: 7,
    color: colors.textLight,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  commValue: {
    fontSize: 14,
    fontFamily: "Helvetica-Bold",
    color: colors.primary,
    letterSpacing: 1,
  },
  // Payment info
  paymentBox: {
    padding: 12,
    backgroundColor: colors.background,
    borderRadius: 4,
    marginBottom: 15,
  },
  // Stamp overlay (PAID, etc.)
  stamp: {
    position: "absolute",
    top: 200,
    right: 50,
    transform: "rotate(-25deg)",
    borderWidth: 3,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 20,
    opacity: 0.15,
  },
  stampText: {
    fontSize: 36,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 3,
  },
});

// ─── Helper: Format currency ──────────────────────
export function fmtCurrency(amount: number): string {
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

// ─── Helper: Format date ──────────────────────────
export function fmtDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("fr-BE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// ─── Helper: Format date long ─────────────────────
export function fmtDateLong(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("fr-BE", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// ─── Helper: Format IBAN ──────────────────────────
export function fmtIBAN(iban: string | null | undefined): string {
  if (!iban) return "—";
  const cleaned = iban.replace(/\s/g, "").toUpperCase();
  return cleaned.replace(/(.{4})/g, "$1 ").trim();
}

// ─── Helper: Format TVA number ────────────────────
export function fmtTVA(tva: string | null | undefined): string {
  if (!tva) return "—";
  const cleaned = tva.replace(/[\s.]/g, "");
  if (cleaned.length !== 12) return tva;
  return `${cleaned.slice(0, 2)}${cleaned.slice(2, 6)}.${cleaned.slice(6, 9)}.${cleaned.slice(9)}`;
}

// ─── Helper: Unit display ─────────────────────────
const unitLabels: Record<string, string> = {
  pce: "pce",
  m2: "m\u00B2",
  m3: "m\u00B3",
  ml: "ml",
  kg: "kg",
  h: "h",
  forfait: "forf.",
  lot: "lot",
  jour: "jour",
  ens: "ens.",
};

export function fmtUnit(unit: string): string {
  return unitLabels[unit] || unit;
}

// ─── Shared Components ────────────────────────────

interface CompanyInfo {
  name: string;
  legal_name?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  country?: string;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  tva_number?: string | null;
  iban?: string | null;
  bic?: string | null;
}

interface ClientInfo {
  first_name: string;
  last_name: string;
  company_name?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  country?: string;
  email?: string | null;
  phone?: string | null;
  tva_number?: string | null;
}

interface LineItemData {
  position: number;
  category?: string | null;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total: number;
  tva_rate?: number;
}

// ─── PDF Header ────────────────────────────────────
export function PDFHeader({
  company,
  docType,
  reference,
  date,
}: {
  company: CompanyInfo;
  docType: string;
  reference: string;
  date: string;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <Text style={styles.companyName}>{company.name}</Text>
        {company.legal_name && (
          <Text style={styles.companyDetail}>{company.legal_name}</Text>
        )}
        {company.address && (
          <Text style={styles.companyDetail}>{company.address}</Text>
        )}
        {(company.postal_code || company.city) && (
          <Text style={styles.companyDetail}>
            {company.postal_code} {company.city}
          </Text>
        )}
        {company.phone && (
          <Text style={styles.companyDetail}>
            {company.phone}
          </Text>
        )}
        {company.email && (
          <Text style={styles.companyDetail}>{company.email}</Text>
        )}
        {company.tva_number && (
          <Text style={[styles.companyDetail, { marginTop: 4 }]}>
            TVA : {fmtTVA(company.tva_number)}
          </Text>
        )}
      </View>
      <View style={styles.headerRight}>
        <Text style={styles.docTitle}>{docType}</Text>
        <Text style={styles.docReference}>{reference}</Text>
        <Text style={styles.docDate}>{fmtDateLong(date)}</Text>
      </View>
    </View>
  );
}

// ─── Info Row (Client + Document Info) ────────────
export function PDFInfoRow({
  client,
  children,
}: {
  client: ClientInfo | null;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoBlock}>
        <Text style={styles.infoBlockTitle}>Client</Text>
        {client ? (
          <>
            <Text style={styles.infoBlockTextBold}>
              {client.first_name} {client.last_name}
            </Text>
            {client.company_name && (
              <Text style={styles.infoBlockText}>{client.company_name}</Text>
            )}
            {client.address && (
              <Text style={styles.infoBlockTextSmall}>{client.address}</Text>
            )}
            {(client.postal_code || client.city) && (
              <Text style={styles.infoBlockTextSmall}>
                {client.postal_code} {client.city}
              </Text>
            )}
            {client.email && (
              <Text style={styles.infoBlockTextSmall}>{client.email}</Text>
            )}
            {client.phone && (
              <Text style={styles.infoBlockTextSmall}>{client.phone}</Text>
            )}
            {client.tva_number && (
              <Text style={styles.infoBlockTextSmall}>
                TVA : {fmtTVA(client.tva_number)}
              </Text>
            )}
          </>
        ) : (
          <Text style={styles.infoBlockTextSmall}>Client non renseigne</Text>
        )}
      </View>
      {children}
    </View>
  );
}

// ─── Subject Box ──────────────────────────────────
export function PDFSubject({ subject }: { subject: string }) {
  return (
    <View style={styles.subjectBox}>
      <Text style={styles.subjectLabel}>Objet</Text>
      <Text style={styles.subjectText}>{subject}</Text>
    </View>
  );
}

// ─── Items Table ──────────────────────────────────
export function PDFItemsTable({ items }: { items: LineItemData[] }) {
  // Group items by category
  let currentCategory = "";

  return (
    <View style={styles.table}>
      {/* Table Header */}
      <View style={styles.tableHeader}>
        <Text style={[styles.tableHeaderText, styles.colPos]}>#</Text>
        <Text style={[styles.tableHeaderText, styles.colDesc]}>
          Description
        </Text>
        <Text style={[styles.tableHeaderText, styles.colQty]}>Qte</Text>
        <Text style={[styles.tableHeaderText, styles.colUnit]}>Unite</Text>
        <Text style={[styles.tableHeaderText, styles.colPrice]}>P.U. HTVA</Text>
        <Text style={[styles.tableHeaderText, styles.colTotal]}>Total HTVA</Text>
      </View>

      {/* Table Body */}
      {items
        .sort((a, b) => a.position - b.position)
        .map((item, index) => {
          const rows: React.ReactNode[] = [];

          // Category row
          if (item.category && item.category !== currentCategory) {
            currentCategory = item.category;
            rows.push(
              <View key={`cat-${index}`} style={styles.tableRowCategory}>
                <Text style={styles.tableCategoryText}>{item.category}</Text>
              </View>
            );
          }

          // Item row
          rows.push(
            <View
              key={`item-${index}`}
              style={[styles.tableRow, index % 2 === 1 ? styles.tableRowAlt : {}]}
            >
              <Text style={[styles.tableCell, styles.colPos]}>
                {item.position}
              </Text>
              <Text style={[styles.tableCell, styles.colDesc]}>
                {item.description}
              </Text>
              <Text style={[styles.tableCell, styles.colQty]}>
                {item.quantity.toLocaleString("fr-BE")}
              </Text>
              <Text style={[styles.tableCell, styles.colUnit]}>
                {fmtUnit(item.unit)}
              </Text>
              <Text style={[styles.tableCell, styles.colPrice]}>
                {fmtCurrency(item.unit_price)}
              </Text>
              <Text
                style={[
                  styles.tableCell,
                  styles.colTotal,
                  { fontFamily: "Helvetica-Bold" },
                ]}
              >
                {fmtCurrency(item.total)}
              </Text>
            </View>
          );

          return rows;
        })}
    </View>
  );
}

// ─── Totals Section ───────────────────────────────
export function PDFTotals({
  subtotal,
  discountPercent,
  discountAmount,
  tvaRate,
  tvaAmount,
  totalTTC,
}: {
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  tvaRate: number;
  tvaAmount: number;
  totalTTC: number;
}) {
  return (
    <View style={styles.totalsContainer}>
      <View style={styles.totalsBox}>
        {/* Subtotal */}
        <View style={[styles.totalRow, styles.totalRowBorder]}>
          <Text style={styles.totalLabel}>Sous-total HTVA</Text>
          <Text style={styles.totalValue}>{fmtCurrency(subtotal)}</Text>
        </View>

        {/* Discount (if any) */}
        {discountPercent > 0 && (
          <View style={[styles.totalRow, styles.totalRowBorder]}>
            <Text style={styles.totalLabel}>
              Remise ({discountPercent}%)
            </Text>
            <Text style={[styles.totalValue, { color: colors.danger }]}>
              -{fmtCurrency(discountAmount)}
            </Text>
          </View>
        )}

        {/* TVA */}
        <View style={[styles.totalRow, styles.totalRowBorder]}>
          <Text style={styles.totalLabel}>TVA ({tvaRate}%)</Text>
          <Text style={styles.totalValue}>{fmtCurrency(tvaAmount)}</Text>
        </View>

        {/* Grand Total */}
        <View style={styles.totalRowGrand}>
          <Text style={styles.totalLabelGrand}>TOTAL TTC</Text>
          <Text style={styles.totalValueGrand}>{fmtCurrency(totalTTC)}</Text>
        </View>
      </View>
    </View>
  );
}

// ─── Notes Section ────────────────────────────────
export function PDFNotes({
  notes,
  conditions,
}: {
  notes?: string | null;
  conditions?: string | null;
}) {
  if (!notes && !conditions) return null;

  return (
    <View style={styles.notesSection}>
      {notes && (
        <View style={{ marginBottom: conditions ? 10 : 0 }}>
          <Text style={styles.notesTitle}>Notes</Text>
          <Text style={styles.notesText}>{notes}</Text>
        </View>
      )}
      {conditions && (
        <View>
          <Text style={styles.notesTitle}>Conditions</Text>
          <Text style={styles.notesText}>{conditions}</Text>
        </View>
      )}
    </View>
  );
}

// ─── Footer ───────────────────────────────────────
export function PDFFooter({ company }: { company: CompanyInfo }) {
  return (
    <View style={styles.footer} fixed>
      <Text style={styles.footerText}>
        {company.name}
        {company.tva_number ? ` | TVA: ${fmtTVA(company.tva_number)}` : ""}
        {company.iban ? ` | IBAN: ${fmtIBAN(company.iban)}` : ""}
      </Text>
      <Text
        style={styles.footerPage}
        render={({ pageNumber, totalPages }) =>
          `Page ${pageNumber} / ${totalPages}`
        }
      />
    </View>
  );
}

// ─── Status Stamp Overlay ─────────────────────────
export function PDFStamp({
  text,
  color,
}: {
  text: string;
  color: string;
}) {
  return (
    <View style={[styles.stamp, { borderColor: color }]}>
      <Text style={[styles.stampText, { color }]}>{text}</Text>
    </View>
  );
}
