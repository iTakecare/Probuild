import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import React from "react";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const { devis_id, to_email, subject, message } = await request.json();

    if (!devis_id || !to_email) {
      return NextResponse.json({ error: "devis_id and to_email are required" }, { status: 400 });
    }

    // Fetch devis with client info
    const { data: devis, error } = await supabaseAdmin
      .from("devis")
      .select("*, client:clients(first_name, last_name, email, company_name, address, postal_code, city)")
      .eq("id", devis_id)
      .single();

    if (error || !devis) {
      return NextResponse.json({ error: "Devis not found" }, { status: 404 });
    }

    // Fetch devis items
    const { data: items } = await supabaseAdmin
      .from("devis_items")
      .select("*")
      .eq("devis_id", devis_id)
      .order("position");

    // Fetch company info
    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("*")
      .eq("id", devis.company_id)
      .single();

    // Generate PDF in memory
    let pdfAttachment: { filename: string; content: Buffer } | null = null;
    try {
      const { renderToBuffer } = await import("@react-pdf/renderer");
      const { DevisDocument } = await import("@/lib/pdf/devis-template");

      const pdfData = {
        devis: { ...devis, items: items || [] },
        company: company || {},
        client: (devis as any).client || {},
      };

      const pdfBuffer = await renderToBuffer(
        React.createElement(DevisDocument as any, pdfData as any) as any
      );
      pdfAttachment = {
        filename: `${devis.reference || "devis"}.pdf`,
        content: Buffer.from(pdfBuffer),
      };
    } catch (pdfErr) {
      console.error("PDF generation error:", pdfErr);
      // Continue without PDF - email still gets sent
    }

    const clientName = (devis as any).client
      ? `${(devis as any).client.first_name} ${(devis as any).client.last_name}`
      : "client";
    const companyName = company?.name || "ProBuild";

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9fafb; padding: 20px;">
        <div style="background: #ffffff; border-radius: 8px; padding: 32px; border: 1px solid #e5e7eb;">
          <div style="text-align: center; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #3b82f6;">
            <h1 style="margin: 0; font-size: 24px; color: #1e293b;">${companyName}</h1>
          </div>

          <p style="color: #334155; font-size: 16px;">Bonjour ${clientName},</p>

          <p style="color: #475569; font-size: 14px; line-height: 1.6;">
            ${message || "Veuillez trouver ci-joint notre devis pour votre projet."}
          </p>

          <div style="background: #f1f5f9; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">R\u00e9f\u00e9rence</td>
                <td style="padding: 4px 0; color: #1e293b; font-size: 13px; font-weight: 600; text-align: right;">${devis.reference || "N/A"}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">Objet</td>
                <td style="padding: 4px 0; color: #1e293b; font-size: 13px; text-align: right;">${devis.subject || "N/A"}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">Montant TTC</td>
                <td style="padding: 4px 0; color: #3b82f6; font-size: 16px; font-weight: 700; text-align: right;">${(devis.total_ttc || 0).toLocaleString("fr-BE", { style: "currency", currency: "EUR" })}</td>
              </tr>
              ${devis.valid_until ? `
              <tr>
                <td style="padding: 4px 0; color: #64748b; font-size: 13px;">Valide jusqu'au</td>
                <td style="padding: 4px 0; color: #1e293b; font-size: 13px; text-align: right;">${new Date(devis.valid_until).toLocaleDateString("fr-BE")}</td>
              </tr>` : ""}
            </table>
          </div>

          ${pdfAttachment ? '<p style="color: #475569; font-size: 13px;">Le devis d\u00e9taill\u00e9 est joint \u00e0 cet email au format PDF.</p>' : ""}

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
        subject: subject || `Devis ${devis.reference || ""} - ${companyName}`,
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

    // Update devis status
    await supabaseAdmin
      .from("devis")
      .update({ status: "envoye", sent_at: new Date().toISOString() })
      .eq("id", devis_id);

    return NextResponse.json({ success: true, pdf_attached: !!pdfAttachment });
  } catch (err: any) {
    console.error("Email send error:", err);
    return NextResponse.json({ error: err.message || "Failed to send email" }, { status: 500 });
  }
}
