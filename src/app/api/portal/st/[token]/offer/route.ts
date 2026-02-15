import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;

    const form = await request.formData();
    const file = form.get("file") as File | null;
    const amountTtc = form.get("amount_ttc") ? Number(form.get("amount_ttc")) : null;
    const amountHt = form.get("amount_ht") ? Number(form.get("amount_ht")) : null;
    const notes = form.get("notes") ? String(form.get("notes")) : null;

    if (!file) {
      return NextResponse.json({ error: "Fichier requis" }, { status: 400 });
    }

    const { data: invitation, error: invError } = await supabaseAdmin
      .from("subcontractor_invitations")
      .select("*")
      .eq("access_token", token)
      .single();

    if (invError || !invitation) {
      return NextResponse.json({ error: "Invitation introuvable" }, { status: 404 });
    }

    const { data: consultation, error: cError } = await supabaseAdmin
      .from("subcontractor_consultations")
      .select("*")
      .eq("id", invitation.consultation_id)
      .single();
    if (cError || !consultation) {
      return NextResponse.json({ error: "Consultation introuvable" }, { status: 404 });
    }

    // Upload to storage (service role)
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const safeName = file.name.replace(/[^\w.\-() ]+/g, "_");
    const filePath = `${consultation.company_id}/subcontractors/${Date.now()}_${safeName}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("documents")
      .upload(filePath, buffer, { contentType: file.type || "application/octet-stream" });
    if (uploadError) throw uploadError;

    const { data: urlData } = supabaseAdmin.storage.from("documents").getPublicUrl(filePath);

    // Create a document record
    const { data: doc, error: docError } = await supabaseAdmin
      .from("documents")
      .insert({
        company_id: consultation.company_id,
        project_id: consultation.project_id,
        name: file.name,
        file_path: filePath,
        file_url: urlData.publicUrl,
        file_size: buffer.length,
        mime_type: file.type,
        category: "devis",
        description: "Offre sous-traitant",
        tags: ["sous_traitant", String(invitation.supplier_id)],
      })
      .select()
      .single();
    if (docError) throw docError;

    // Create offer record
    const { data: offer, error: offerError } = await supabaseAdmin
      .from("subcontractor_offers")
      .insert({
        company_id: consultation.company_id,
        consultation_id: consultation.id,
        invitation_id: invitation.id,
        supplier_id: invitation.supplier_id,
        project_id: consultation.project_id,
        lot_id: consultation.lot_id,
        document_id: doc.id,
        currency: "EUR",
        amount_ttc: Number.isFinite(amountTtc as any) ? amountTtc : null,
        amount_ht: Number.isFinite(amountHt as any) ? amountHt : null,
        notes,
        status: "received",
      })
      .select()
      .single();
    if (offerError) throw offerError;

    // Update invitation as responded
    await supabaseAdmin
      .from("subcontractor_invitations")
      .update({
        status: "responded",
        response_submitted_at: new Date().toISOString(),
      })
      .eq("id", invitation.id);

    return NextResponse.json({ success: true, offer });
  } catch (err: any) {
    console.error("Offer upload error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

