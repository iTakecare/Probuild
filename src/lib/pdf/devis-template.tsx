/**
 * PDF Template for Devis (Quotes)
 * Professional Belgian BTP format
 */
import React from "react";
import { Document, Page, View, Text } from "@react-pdf/renderer";
import {
  styles,
  fmtCurrency,
  fmtDate,
  fmtDateLong,
  PDFHeader,
  PDFInfoRow,
  PDFSubject,
  PDFItemsTable,
  PDFTotals,
  PDFNotes,
  PDFFooter,
  PDFStamp,
} from "./components";

interface DevisData {
  id: string;
  reference: string;
  subject: string;
  description?: string | null;
  status: string;
  issue_date: string;
  validity_date?: string | null;
  subtotal: number;
  discount_percent: number;
  discount_amount: number;
  tva_rate: number;
  tva_amount: number;
  total_ttc: number;
  notes?: string | null;
  conditions?: string | null;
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
  default_devis_validity?: number;
}

export function DevisDocument({
  devis,
  company,
}: {
  devis: DevisData;
  company: CompanyData;
}) {
  const items = devis.items || [];
  const statusStamp = getDevisStamp(devis.status);

  return (
    <Document
      title={`Devis ${devis.reference}`}
      author={company.name}
      subject={devis.subject}
      creator="BuildFlow SaaS"
    >
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <PDFHeader
          company={company}
          docType="Devis"
          reference={devis.reference}
          date={devis.issue_date}
        />

        {/* Status stamp if accepted/refused */}
        {statusStamp && (
          <PDFStamp text={statusStamp.text} color={statusStamp.color} />
        )}

        {/* Client + Document info */}
        <PDFInfoRow client={devis.client || null}>
          <View style={styles.infoBlock}>
            <Text style={styles.infoBlockTitle}>Informations devis</Text>
            <View style={{ flexDirection: "row", marginBottom: 3 }}>
              <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                Reference :
              </Text>
              <Text style={styles.infoBlockText}>{devis.reference}</Text>
            </View>
            <View style={{ flexDirection: "row", marginBottom: 3 }}>
              <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                Date :
              </Text>
              <Text style={styles.infoBlockText}>
                {fmtDate(devis.issue_date)}
              </Text>
            </View>
            {devis.validity_date && (
              <View style={{ flexDirection: "row", marginBottom: 3 }}>
                <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                  Validite :
                </Text>
                <Text style={styles.infoBlockText}>
                  {fmtDate(devis.validity_date)}
                </Text>
              </View>
            )}
            <View style={{ flexDirection: "row" }}>
              <Text style={[styles.infoBlockTextSmall, { width: 80 }]}>
                TVA applicable :
              </Text>
              <Text style={styles.infoBlockText}>{devis.tva_rate}%</Text>
            </View>
          </View>
        </PDFInfoRow>

        {/* Subject */}
        <PDFSubject subject={devis.subject} />

        {/* Description */}
        {devis.description && (
          <View style={{ marginBottom: 15 }}>
            <Text style={{ fontSize: 8.5, color: "#64748b", lineHeight: 1.5 }}>
              {devis.description}
            </Text>
          </View>
        )}

        {/* Items table */}
        {items.length > 0 && <PDFItemsTable items={items} />}

        {/* Totals */}
        <PDFTotals
          subtotal={devis.subtotal}
          discountPercent={devis.discount_percent}
          discountAmount={devis.discount_amount}
          tvaRate={devis.tva_rate}
          tvaAmount={devis.tva_amount}
          totalTTC={devis.total_ttc}
        />

        {/* TVA renovation note */}
        {devis.tva_rate === 6 && (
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
              {`TVA a 6% applicable conformement a l'AR du 20/12/2012 relatif aux travaux de renovation de logements prives de plus de 10 ans. L'entrepreneur atteste que les conditions d'application du taux reduit de TVA sont remplies.`}
            </Text>
          </View>
        )}

        {/* Notes & conditions */}
        <PDFNotes notes={devis.notes} conditions={devis.conditions} />

        {/* Default conditions if none specified */}
        {!devis.conditions && (
          <View style={styles.notesSection}>
            <Text style={styles.notesTitle}>Conditions generales</Text>
            <Text style={styles.notesText}>
              {`\u2022 Ce devis est valable ${company.default_devis_validity || 30} jours a compter de sa date d'emission.\n\u2022 Paiement : ${company.default_payment_terms || 30} jours date de facture.\n\u2022 Tout travail supplementaire non prevu dans ce devis fera l'objet d'un avenant.\n\u2022 Les prix s'entendent hors TVA sauf mention contraire.`}
            </Text>
          </View>
        )}

        {/* Signature section */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginTop: 20,
            gap: 40,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 8,
                fontFamily: "Helvetica-Bold",
                color: "#1e3a5f",
                marginBottom: 6,
              }}
            >
              Bon pour accord
            </Text>
            <Text style={{ fontSize: 7.5, color: "#94a3b8", marginBottom: 30 }}>
              Date et signature du client (precedee de la mention &quot;Lu et
              approuve&quot;)
            </Text>
            <View
              style={{
                borderBottomWidth: 0.5,
                borderBottomColor: "#cbd5e1",
                paddingBottom: 2,
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 8,
                fontFamily: "Helvetica-Bold",
                color: "#1e3a5f",
                marginBottom: 6,
              }}
            >
              L&apos;entrepreneur
            </Text>
            <Text style={{ fontSize: 7.5, color: "#94a3b8", marginBottom: 30 }}>
              {company.name}
            </Text>
            <View
              style={{
                borderBottomWidth: 0.5,
                borderBottomColor: "#cbd5e1",
                paddingBottom: 2,
              }}
            />
          </View>
        </View>

        {/* Footer */}
        <PDFFooter company={company} />
      </Page>
    </Document>
  );
}

function getDevisStamp(
  status: string
): { text: string; color: string } | null {
  switch (status) {
    case "accepte":
      return { text: "Accepte", color: "#22c55e" };
    case "refuse":
      return { text: "Refuse", color: "#ef4444" };
    case "expire":
      return { text: "Expire", color: "#f59e0b" };
    default:
      return null;
  }
}
