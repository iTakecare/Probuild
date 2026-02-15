type Party = {
  name?: string | null;
  legal_name?: string | null;
  tva_number?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  country?: string | null;
  email?: string | null;
  phone?: string | null;
  iban?: string | null;
  bic?: string | null;
};

export type UblInvoiceInput = {
  facture: {
    reference: string;
    type?: string | null;
    subject: string;
    issue_date: string;
    due_date?: string | null;
    subtotal: number;
    discount_percent?: number | null;
    discount_amount?: number | null;
    tva_rate: number;
    tva_amount: number;
    total_ttc: number;
    structured_communication?: string | null;
  };
  company: Party;
  client: Party;
  items: Array<{
    position: number;
    category?: string | null;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    tva_rate?: number | null;
  }>;
};

function xmlEscape(v: unknown) {
  const s = String(v ?? "");
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function amount(n: number) {
  const x = Number(n || 0);
  return x.toFixed(2);
}

function cleanVat(vat: string | null | undefined) {
  if (!vat) return "";
  return vat.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function invoiceTypeCode(type: string | null | undefined) {
  const t = String(type || "facture");
  // 380: Commercial invoice, 381: Credit note
  if (t === "avoir") return "381";
  return "380";
}

function countryCode(country: string | null | undefined) {
  const c = String(country || "BE").toUpperCase();
  // Minimal: accept BE/FR/NL... else fallback to BE
  if (/^[A-Z]{2}$/.test(c)) return c;
  return "BE";
}

export function generateUblInvoiceXml(input: UblInvoiceInput) {
  const f = input.facture;
  const supplier = input.company;
  const customer = input.client;

  const currency = "EUR";
  const vatRate = Number(f.tva_rate || 0);

  const subtotal = Number(f.subtotal || 0);
  const discountAmount = Number(f.discount_amount || 0);
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(f.tva_amount || 0);
  const total = Number(f.total_ttc || 0);

  const supplierVat = cleanVat(supplier.tva_number);
  const customerVat = cleanVat(customer.tva_number);

  const supplierName = supplier.legal_name || supplier.name || "Entreprise";
  const customerName = customer.legal_name || customer.name || "Client";

  const lines = (input.items || [])
    .filter((i) => String(i.description || "").trim().length > 0)
    .map((i, idx) => {
      const qty = Number(i.quantity || 0);
      const unitPrice = Number(i.unit_price || 0);
      const lineAmount = qty * unitPrice;
      const unit = i.unit || "C62";
      const lineVatRate = Number(i.tva_rate ?? vatRate);

      // Peppol expects UN/CEFACT unit codes; we keep existing value and fallback.
      const unitCode = unit === "pce" ? "C62" : unit === "h" ? "HUR" : unit === "jour" ? "DAY" : unit;

      return `
    <cac:InvoiceLine>
      <cbc:ID>${idx + 1}</cbc:ID>
      <cbc:InvoicedQuantity unitCode="${xmlEscape(unitCode)}">${qty}</cbc:InvoicedQuantity>
      <cbc:LineExtensionAmount currencyID="${currency}">${amount(lineAmount)}</cbc:LineExtensionAmount>
      <cac:Item>
        <cbc:Name>${xmlEscape(i.description)}</cbc:Name>
        <cac:ClassifiedTaxCategory>
          <cbc:ID>S</cbc:ID>
          <cbc:Percent>${lineVatRate}</cbc:Percent>
          <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
        </cac:ClassifiedTaxCategory>
      </cac:Item>
      <cac:Price>
        <cbc:PriceAmount currencyID="${currency}">${amount(unitPrice)}</cbc:PriceAmount>
      </cac:Price>
    </cac:InvoiceLine>`;
    })
    .join("");

  // Minimal EN16931 / Peppol BIS identifiers
  const customizationId = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
  const profileId = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";

  // Note: This is a pragmatic generator, not a full Peppol compliance implementation.
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>${xmlEscape(customizationId)}</cbc:CustomizationID>
  <cbc:ProfileID>${xmlEscape(profileId)}</cbc:ProfileID>
  <cbc:ID>${xmlEscape(f.reference)}</cbc:ID>
  <cbc:IssueDate>${xmlEscape(f.issue_date)}</cbc:IssueDate>
  ${f.due_date ? `<cbc:DueDate>${xmlEscape(f.due_date)}</cbc:DueDate>` : ""}
  <cbc:InvoiceTypeCode>${invoiceTypeCode(f.type)}</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>
  <cbc:Note>${xmlEscape(f.subject)}</cbc:Note>

  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyName><cbc:Name>${xmlEscape(supplierName)}</cbc:Name></cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${xmlEscape(supplier.address || "")}</cbc:StreetName>
        <cbc:CityName>${xmlEscape(supplier.city || "")}</cbc:CityName>
        <cbc:PostalZone>${xmlEscape(supplier.postal_code || "")}</cbc:PostalZone>
        <cac:Country><cbc:IdentificationCode>${countryCode(supplier.country)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      ${supplierVat ? `
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${xmlEscape(supplierVat)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>` : ""}
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${xmlEscape(supplierName)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
      ${(supplier.email || supplier.phone) ? `
      <cac:Contact>
        ${supplier.email ? `<cbc:ElectronicMail>${xmlEscape(supplier.email)}</cbc:ElectronicMail>` : ""}
        ${supplier.phone ? `<cbc:Telephone>${xmlEscape(supplier.phone)}</cbc:Telephone>` : ""}
      </cac:Contact>` : ""}
    </cac:Party>
  </cac:AccountingSupplierParty>

  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyName><cbc:Name>${xmlEscape(customerName)}</cbc:Name></cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${xmlEscape(customer.address || "")}</cbc:StreetName>
        <cbc:CityName>${xmlEscape(customer.city || "")}</cbc:CityName>
        <cbc:PostalZone>${xmlEscape(customer.postal_code || "")}</cbc:PostalZone>
        <cac:Country><cbc:IdentificationCode>${countryCode(customer.country)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      ${customerVat ? `
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${xmlEscape(customerVat)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>` : ""}
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${xmlEscape(customerName)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
      ${(customer.email || customer.phone) ? `
      <cac:Contact>
        ${customer.email ? `<cbc:ElectronicMail>${xmlEscape(customer.email)}</cbc:ElectronicMail>` : ""}
        ${customer.phone ? `<cbc:Telephone>${xmlEscape(customer.phone)}</cbc:Telephone>` : ""}
      </cac:Contact>` : ""}
    </cac:Party>
  </cac:AccountingCustomerParty>

  ${(supplier.iban || f.structured_communication) ? `
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>
    ${f.structured_communication ? `<cbc:PaymentID>${xmlEscape(f.structured_communication)}</cbc:PaymentID>` : ""}
    ${supplier.iban ? `
    <cac:PayeeFinancialAccount>
      <cbc:ID>${xmlEscape(supplier.iban)}</cbc:ID>
      ${supplier.bic ? `<cbc:Name>${xmlEscape(supplier.bic)}</cbc:Name>` : ""}
    </cac:PayeeFinancialAccount>` : ""}
  </cac:PaymentMeans>` : ""}

  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${currency}">${amount(taxAmount)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${currency}">${amount(taxable)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${currency}">${amount(taxAmount)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${vatRate}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>

  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${currency}">${amount(subtotal)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${currency}">${amount(taxable)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${currency}">${amount(total)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${currency}">${amount(total)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  ${lines}
</Invoice>`;
}

