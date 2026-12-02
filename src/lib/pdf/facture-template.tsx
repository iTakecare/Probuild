/**
 * PDF Template for Factures (Invoices)
 * Professional Belgian BTP format with structured communication
 */
import React from "react";
import { Document, Page, View, Text } from "@react-pdf/renderer";
import {
  styles,
  fmtCurrency,
  fmtDate,
  fmtDateLong,
  fmtIBAN,
  fmtTVA,
  PDFHeader,
  PDFInfoRow,
  PDFSubject,
  PDFItemsTable,
  PDFTotals,
  PDFNotes,
  PDFFooter,
  PDFStamp,
} from "./components";

interface FactureData {
  id: string;
  reference: string;
  type: string; // facture, acompte, avoir, proforma
  subject: string;
  description?: string | null;
  status: string;
  issue_date: string;
  due_date?: string | null;
  subtotal: number;
  discount_percent: number;
  discount_amount: number;
  tva_rate: number;
  tva_amount: number;
  total_ttc: number;
  amount_paid: number;
  amount_remaining: number;
  structured_communication?: string | null;
  notes?: string | null;
  conditions?: string | null;
  devis_id?: string | null;
  paid_at?: string | null;
  client?: {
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
  } | null;
  items?: Array<{
    position: number;
    category?: string | null;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    total: number;
    tva_rate?: number;
  }>;
  payments?: Array<{
    id: string;
    amount: number;
    date: string;
    method?: string | null;
    reference?: string | null;
  }>;
  devis?: {
    reference: string;
  } | null;
}

interface CompanyData {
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
  default_payment_terms?: number;
}

const factureTypeLabels: Record<string, string> = {
  facture: "Facture",
  acompte: "Facture d'acompte",
  avoir: "Note de credit",
  proforma: "Facture proforma",
};

const paymentMethodLabels: Record<string, string> = {
  virement: "Virement",
  cheque: "Cheque",
  especes: "Especes",
  carte: "Carte",
  autre: "Autre",
};

export function FactureDocument({
  facture,
  company,
}: {
  facture: FactureData;
  company: CompanyData;
}) {
  const items = facture.items || [];
  const payments = facture.payments || [];
  const statusStamp = getFactureStamp(facture.status);
  const docTypeLabel = factureTypeLabels[facture.type] || "Facture";

  return (
    <Document
      title={`${docTypeLabel} ${facture.reference}`}
      author={company.name}
      subject={facture.subject}
      creator="BuildFlow SaaS"
    >
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <PDFHeader
          company={company}
          docType={docTypeLabel}
          reference={facture.reference}
          date={facture.issue_date}
        />

        {/* Status stamp */}
        {statusStamp && (
          <PDFStamp text={statusStamp.text} color={statusStamp.color} />
        )}

        {/* Client + Document info */}
        <PDFInfoRow client={facture.client || null}>
          <View style={styles.infoBlock}>
            <Text style={styles.infoBlockTitle}>
              Informations {docTypeLabel.toLowerCase()}
            </Text>
            <View style={{ flexDirection: "row", marginBottom: 3 }}>
              <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                Reference :
              </Text>
              <Text style={styles.infoBlockText}>{facture.reference}</Text>
            </View>
            <View style={{ flexDirection: "row", marginBottom: 3 }}>
              <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                Date :
              </Text>
              <Text style={styles.infoBlockText}>
                {fmtDate(facture.issue_date)}
              </Text>
            </View>
            {facture.due_date && (
              <View style={{ flexDirection: "row", marginBottom: 3 }}>
                <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                  Echeance :
                </Text>
                <Text style={styles.infoBlockText}>
                  {fmtDate(facture.due_date)}
                </Text>
              </View>
            )}
            <View style={{ flexDirection: "row", marginBottom: 3 }}>
              <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                TVA applicable :
              </Text>
              <Text style={styles.infoBlockText}>{facture.tva_rate}%</Text>
            </View>
            {facture.devis && (
              <View style={{ flexDirection: "row" }}>
                <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                  Devis ref. :
                </Text>
                <Text style={styles.infoBlockText}>
                  {facture.devis.reference}
                </Text>
              </View>
            )}
          </View>
        </PDFInfoRow>

        {/* Subject */}
        <PDFSubject subject={facture.subject} />

        {/* Description */}
        {facture.description && (
          <View style={{ marginBottom: 15 }}>
            <Text style={{ fontSize: 8.5, color: "#64748b", lineHeight: 1.5 }}>
              {facture.description}
            </Text>
          </View>
        )}

        {/* Items table */}
        {items.length > 0 && <PDFItemsTable items={items} />}

        {/* Totals */}
        <PDFTotals
          subtotal={facture.subtotal}
          discountPercent={facture.discount_percent}
          discountAmount={facture.discount_amount}
          tvaRate={facture.tva_rate}
          tvaAmount={facture.tva_amount}
          totalTTC={facture.total_ttc}
        />

        {/* Payment status for partially paid / paid invoices */}
        {facture.amount_paid > 0 && (
          <View style={styles.totalsContainer}>
            <View style={styles.totalsBox}>
              <View style={[styles.totalRow, styles.totalRowBorder]}>
                <Text style={styles.totalLabel}>Deja paye</Text>
                <Text style={[styles.totalValue, { color: "#22c55e" }]}>
                  {fmtCurrency(facture.amount_paid)}
                </Text>
              </View>
              <View
                style={[
                  styles.totalRow,
                  {
                    backgroundColor: facture.amount_remaining > 0 ? "#fef2f2" : "#f0fdf4",
                    borderRadius: 4,
                    marginTop: 4,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.totalLabel,
                    {
                      fontFamily: "Helvetica-Bold",
                      color: facture.amount_remaining > 0 ? "#ef4444" : "#22c55e",
                    },
                  ]}
                >
                  {facture.amount_remaining > 0 ? "Solde restant" : "Solde"}
                </Text>
                <Text
                  style={[
                    styles.totalValue,
                    {
                      color: facture.amount_remaining > 0 ? "#ef4444" : "#22c55e",
                    },
                  ]}
                >
                  {fmtCurrency(facture.amount_remaining)}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Payment history */}
        {payments.length > 0 && (
          <View style={{ marginBottom: 15 }}>
            <Text style={styles.notesTitle}>Historique des paiements</Text>
            <View
              style={{
                borderWidth: 0.5,
                borderColor: "#e2e8f0",
                borderRadius: 3,
              }}
            >
              {/* Payment header */}
              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: "#f8fafc",
                  paddingVertical: 4,
                  paddingHorizontal: 8,
                  borderBottomWidth: 0.5,
                  borderBottomColor: "#e2e8f0",
                }}
              >
                <Text
                  style={{
                    fontSize: 7,
                    fontFamily: "Helvetica-Bold",
                    color: "#64748b",
                    width: "25%",
                  }}
                >
                  Date
                </Text>
                <Text
                  style={{
                    fontSize: 7,
                    fontFamily: "Helvetica-Bold",
                    color: "#64748b",
                    width: "25%",
                  }}
                >
                  Methode
                </Text>
                <Text
                  style={{
                    fontSize: 7,
                    fontFamily: "Helvetica-Bold",
                    color: "#64748b",
                    width: "25%",
                  }}
                >
                  Reference
                </Text>
                <Text
                  style={{
                    fontSize: 7,
                    fontFamily: "Helvetica-Bold",
                    color: "#64748b",
                    width: "25%",
                    textAlign: "right",
                  }}
                >
                  Montant
                </Text>
              </View>
              {/* Payment rows */}
              {payments.map((p, i) => (
                <View
                  key={p.id}
                  style={{
                    flexDirection: "row",
                    paddingVertical: 4,
                    paddingHorizontal: 8,
                    borderBottomWidth:
                      i < payments.length - 1 ? 0.5 : 0,
                    borderBottomColor: "#f1f5f9",
                  }}
                >
                  <Text style={{ fontSize: 8, color: "#1a1a1a", width: "25%" }}>
                    {fmtDate(p.date)}
                  </Text>
                  <Text style={{ fontSize: 8, color: "#1a1a1a", width: "25%" }}>
                    {paymentMethodLabels[p.method || ""] || p.method || "—"}
                  </Text>
                  <Text style={{ fontSize: 8, color: "#64748b", width: "25%" }}>
                    {p.reference || "—"}
                  </Text>
                  <Text
                    style={{
                      fontSize: 8,
                      fontFamily: "Helvetica-Bold",
                      color: "#22c55e",
                      width: "25%",
                      textAlign: "right",
                    }}
                  >
                    {fmtCurrency(p.amount)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* TVA renovation note */}
        {facture.tva_rate === 6 && (
          <View
            style={{
              padding: 8,
              backgroundColor: "#eff6ff",
              borderRadius: 3,
              marginBottom: 15,
              borderLeftWidth: 2,
              borderLeftColor: "#3b82f6",
            }}
          >
            <Text style={{ fontSize: 7.5, color: "#1e40af", lineHeight: 1.4 }}>
              {`TVA a 6% applicable conformement a l'AR du 20/12/2012 relatif aux travaux de renovation de logements prives de plus de 10 ans.`}
            </Text>
          </View>
        )}

        {/* Structured communication box */}
        {facture.structured_communication &&
          facture.status !== "payee" && (
            <View style={styles.commBox}>
              <Text style={styles.commLabel}>
                Communication structuree pour le paiement
              </Text>
              <Text style={styles.commValue}>
                {facture.structured_communication}
              </Text>
            </View>
          )}

        {/* Payment info */}
        {facture.status !== "payee" && company.iban && (
          <View style={styles.paymentBox}>
            <Text style={styles.notesTitle}>Informations de paiement</Text>
            <View style={{ flexDirection: "row", gap: 30 }}>
              <View>
                <Text
                  style={{ fontSize: 7.5, color: "#94a3b8", marginBottom: 2 }}
                >
                  Beneficiaire
                </Text>
                <Text
                  style={{
                    fontSize: 9,
                    fontFamily: "Helvetica-Bold",
                    color: "#1a1a1a",
                  }}
                >
                  {company.name}
                </Text>
              </View>
              <View>
                <Text
                  style={{ fontSize: 7.5, color: "#94a3b8", marginBottom: 2 }}
                >
                  IBAN
                </Text>
                <Text
                  style={{
                    fontSize: 9,
                    fontFamily: "Helvetica-Bold",
                    color: "#1a1a1a",
                  }}
                >
                  {fmtIBAN(company.iban)}
                </Text>
              </View>
              {company.bic && (
                <View>
                  <Text
                    style={{
                      fontSize: 7.5,
                      color: "#94a3b8",
                      marginBottom: 2,
                    }}
                  >
                    BIC
                  </Text>
                  <Text
                    style={{
                      fontSize: 9,
                      fontFamily: "Helvetica-Bold",
                      color: "#1a1a1a",
                    }}
                  >
                    {company.bic}
                  </Text>
                </View>
              )}
            </View>
            {facture.due_date && (
              <Text
                style={{
                  fontSize: 7.5,
                  color: "#64748b",
                  marginTop: 6,
                }}
              >
                A payer avant le {fmtDateLong(facture.due_date)}
              </Text>
            )}
          </View>
        )}

        {/* Notes & conditions */}
        <PDFNotes notes={facture.notes} conditions={facture.conditions} />

        {/* Default conditions if none specified */}
        {!facture.conditions && (
          <View style={styles.notesSection}>
            <Text style={styles.notesTitle}>Conditions de paiement</Text>
            <Text style={styles.notesText}>
              {`\u2022 Paiement a ${company.default_payment_terms || 30} jours date de facture.\n\u2022 En cas de retard de paiement, un interet de retard de 10% par an sera applique de plein droit.\n\u2022 Toute facture non contestee dans les 8 jours de sa reception est consideree comme acceptee.\n\u2022 En cas de litige, les tribunaux de l'arrondissement du siege de l'entrepreneur sont seuls competents.`}
            </Text>
          </View>
        )}

        {/* Footer */}
        <PDFFooter company={company} />
      </Page>
    </Document>
  );
}

function getFactureStamp(
  status: string
): { text: string; color: string } | null {
  switch (status) {
    case "payee":
      return { text: "Payee", color: "#22c55e" };
    case "annulee":
      return { text: "Annulee", color: "#ef4444" };
    default:
      return null;
  }
}
