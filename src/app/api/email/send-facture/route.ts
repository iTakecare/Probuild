import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import React from "react";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const { facture_id, to_email, subject, message } = await request.json();

    if (!facture_id || !to_email) {
      return NextResponse.json({ error: "facture_id and to_email are required" }, { status: 400 });
    }

    // Fetch facture with client info
    const { data: facture, error } = await supabaseAdmin
      .from("factures")
      .select("*, client:clients(first_name, last_name, email, company_name, address, postal_code, city)")
      .eq("id", facture_id)
      .single();

    if (error || !facture) {
      return NextResponse.json({ error: "Facture not found" }, { status: 404 });
    }

    // Gating: architect validation required before sending
    if ((facture as any).architect_required && (facture as any).architect_status !== "approved") {
      return NextResponse.json(
        { error: "Validation architecte requise avant envoi" },
        { status: 409 }
      );
    }

    // Fetch facture items
    const { data: items } = await supabaseAdmin
      .from("facture_items")
      .select("*")
      .eq("facture_id", facture_id)
      .order("position");

    // Fetch payments
    const { data: payments } = await supabaseAdmin
      .from("payments")
      .select("*")
      .eq("facture_id", facture_id)
      .order("payment_date", { ascending: false });

    // Fetch company info
    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("*")
      .eq("id", facture.company_id)
      .single();

    // Fetch linked devis if exists
    let devisRef = null;
    if (facture.devis_id) {
      const { data: devis } = await supabaseAdmin
        .from("devis")
        .select("reference")
        .eq("id", facture.devis_id)
        .single();
      devisRef = devis?.reference || null;
    }

    // Generate PDF in memory
    let pdfAttachment: { filename: string; content: Buffer } | null = null;
    try {
      const { renderToBuffer } = await import("@react-pdf/renderer");
      const { FactureDocument } = await import("@/lib/pdf/facture-template");

      const pdfData = {
        facture: { ...facture, items: items || [], payments: payments || [] },
        company: company || {},
        client: (facture as any).client || {},
        devisReference: devisRef,
      };

      const pdfBuffer = await renderToBuffer(
        React.createElement(FactureDocument as any, pdfData as any) as any
      );
      pdfAttachment = {
        filename: `${facture.reference || "facture"}.pdf`,
        content: Buffer.from(pdfBuffer),
      };
    } catch (pdfErr) {
      console.error("PDF generation error:", pdfErr);
    }

    const clientName = (facture as any).client
      ? `${(facture as any).client.first_name} ${(facture as any).client.last_name}`
      : "client";
    const companyName = company?.name || "ProBuild";
    const amountDue = (facture.total_ttc || 0) - (facture.amount_paid || 0);
    const structuredComm = facture.structured_communication || "";

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9fafb; padding: 20px;">
        <div style="background: #ffffff; border-radius: 8px; padding: 32px; border: 1px solid #e5e7eb;">
          <div style="text-align: center; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #3b82f6;">
            <h1 style="margin: 0; font-size: 24px; color: #1e293b;">${companyName}</h1>
          </div>

          <p style="color: #334155; font-size: 16px;">Bonjour ${clientName},</p>

          <p style="color: #475569; font-size: 14px; line-height: 1.6;">
            ${message || "Veuillez trouver ci-joint notre facture."}
          </p>

          <div style="background: #f1f5f9; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">R\u00e9f\u00e9rence</td>
                <td style="padding: 4px 0; color: #1e293b; font-size: 13px; font-weight: 600; text-align: right;">${facture.reference || "N/A"}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">Montant TTC</td>
                <td style="padding: 4px 0; color: #1e293b; font-size: 16px; font-weight: 700; text-align: right;">${(facture.total_ttc || 0).toLocaleString("fr-BE", { style: "currency", currency: "EUR" })}</td>
              </tr>
              ${facture.amount_paid > 0 ? `
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">D\u00e9j\u00e0 pay\u00e9</td>
                <td style="padding: 4px 0; color: #22c55e; font-size: 13px; font-weight: 600; text-align: right;">${(facture.amount_paid || 0).toLocaleString("fr-BE", { style: "currency", currency: "EUR" })}</td>
              </tr>` : ""}
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">Montant d\u00fb</td>
                <td style="padding: 4px 0; color: #ef4444; font-size: 16px; font-weight: 700; text-align: right;">${amountDue.toLocaleString("fr-BE", { style: "currency", currency: "EUR" })}</td>
              </tr>
              ${facture.due_date ? `
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">\u00c9ch\u00e9ance</td>
                <td style="padding: 4px 0; color: #1e293b; font-size: 13px; text-align: right;">${new Date(facture.due_date).toLocaleDateString("fr-BE")}</td>
              </tr>` : ""}
            </table>
          </div>

          ${structuredComm ? `
          <div style="background: #dbeafe; border-radius: 8px; padding: 12px; margin: 16px 0; text-align: center;">
            <p style="color: #64748b; font-size: 11px; margin: 0 0 4px 0;">Communication structur\u00e9e pour le virement</p>
            <p style="color: #1e40af; font-size: 18px; font-weight: 700; font-family: monospace; margin: 0;">${structuredComm}</p>
          </div>` : ""}

          ${company?.iban ? `
          <div style="background: #f0fdf4; border-radius: 8px; padding: 12px; margin: 16px 0;">
            <p style="color: #64748b; font-size: 11px; margin: 0 0 4px 0;">Coordonn\u00e9es bancaires</p>
            <p style="color: #166534; font-size: 13px; font-family: monospace; margin: 0;">IBAN: ${company.iban}</p>
            ${company.bic ? `<p style="color: #166534; font-size: 13px; font-family: monospace; margin: 4px 0 0 0;">BIC: ${company.bic}</p>` : ""}
          </div>` : ""}

          ${pdfAttachment ? '<p style="color: #475569; font-size: 13px;">La facture d\u00e9taill\u00e9e est jointe \u00e0 cet email au format PDF.</p>' : ""}

          <p style="color: #475569; font-size: 14px; margin-top: 24px;">Cordialement,<br/><strong>${companyName}</strong></p>
        </div>
        <p style="text-align: center; color: #94a3b8; font-size: 11px; margin-top: 16px;">
          Envoy\u00e9 via ProBuild
        </p>
      </div>
    `;

    // Send email via Resend if API key is configured
    if (process.env.RESEND_API_KEY) {
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);

      const emailOptions: any = {
        from: `${companyName} <noreply@probuild.be>`,
        to: [to_email],
        subject: subject || `Facture ${facture.reference || ""} - ${companyName}`,
        html: htmlContent,
      };

      if (pdfAttachment) {
        emailOptions.attachments = [
          {
            filename: pdfAttachment.filename,
            content: pdfAttachment.content,
          },
        ];
      }

      await resend.emails.send(emailOptions);
    }

    // Update facture status
    await supabaseAdmin
      .from("factures")
      .update({ status: "envoyee", sent_at: new Date().toISOString() })
      .eq("id", facture_id);

    return NextResponse.json({ success: true, pdf_attached: !!pdfAttachment });
  } catch (err: any) {
    console.error("Email send error:", err);
    return NextResponse.json({ error: err.message || "Failed to send email" }, { status: 500 });
  }
}
