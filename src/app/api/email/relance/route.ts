import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const { facture_id } = await request.json();

    if (!facture_id) {
      return NextResponse.json({ error: "facture_id is required" }, { status: 400 });
    }

    // Fetch facture with client
    const { data: facture, error } = await supabaseAdmin
      .from("factures")
      .select("*, client:clients(first_name, last_name, email)")
      .eq("id", facture_id)
      .single();

    if (error || !facture) {
      return NextResponse.json({ error: "Facture not found" }, { status: 404 });
    }

    const clientEmail = (facture as any).client?.email;
    if (!clientEmail) {
      return NextResponse.json({ error: "Client email not found" }, { status: 400 });
    }

    const amountDue = (facture.total_ttc || 0) - (facture.amount_paid || 0);

    // Send reminder email via Resend if configured
    if (process.env.RESEND_API_KEY) {
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);

      await resend.emails.send({
        from: "ProBuild <noreply@probuild.be>",
        to: [clientEmail],
        subject: `Rappel - Facture ${facture.reference || ""} en attente`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2>Rappel de paiement</h2>
            <p>Cher(e) ${(facture as any).client?.first_name || "client"},</p>
            <p>Nous vous rappelons que la facture <strong>${facture.reference || ""}</strong> est en attente de paiement.</p>
            <p>Montant restant dû: <strong>${amountDue.toLocaleString("fr-BE", { style: "currency", currency: "EUR" })}</strong></p>
            <p>Merci de bien vouloir procéder au règlement dans les meilleurs délais.</p>
            <p>Cordialement,</p>
          </div>
        `,
      });
    }

    // Create notification
    await supabaseAdmin
      .from("notifications")
      .insert({
        company_id: facture.company_id,
        user_id: facture.company_id, // Will need the actual user_id
        type: "relance",
        title: `Relance envoyée - ${facture.reference}`,
        message: `Une relance a été envoyée au client pour la facture ${facture.reference}.`,
      });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Relance error:", err);
    return NextResponse.json({ error: err.message || "Failed to send relance" }, { status: 500 });
  }
}
