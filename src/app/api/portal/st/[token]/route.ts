import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const supabaseAdmin = createAdminClient();
    const { token } = await params;

    const { data: invitation, error: invError } = await supabaseAdmin
      .from("subcontractor_invitations")
      .select("*")
      .eq("access_token", token)
      .single();

    if (invError || !invitation) {
      return NextResponse.json({ error: "Invitation introuvable" }, { status: 404 });
    }

    // Touch invitation metrics (best-effort)
    try {
      const nextStatus = invitation.status === "invited" ? "viewed" : invitation.status;
      await supabaseAdmin
        .from("subcontractor_invitations")
        .update({
          last_visited_at: new Date().toISOString(),
          status: nextStatus,
        })
        .eq("id", invitation.id);
    } catch {
      // ignore
    }

    // Fetch supplier from subcontractors table first, fallback to suppliers
    let supplierData: any = null;
    if (invitation.subcontractor_id) {
      const { data: sc } = await supabaseAdmin
        .from("subcontractors")
        .select("id, name, contact_name, email, phone, city")
        .eq("id", invitation.subcontractor_id)
        .single();
      supplierData = sc;
    }
    if (!supplierData && invitation.supplier_id) {
      const { data: sp } = await supabaseAdmin
        .from("suppliers")
        .select("id, name, contact_name, email, phone, city")
        .eq("id", invitation.supplier_id)
        .single();
      supplierData = sp;
    }

    const [{ data: consultation }, { data: docs }, { data: offers }, { data: messages }] =
      await Promise.all([
        supabaseAdmin
          .from("subcontractor_consultations")
          .select("*, project:projects(id, name, address, city), lot:project_phases(id, name, description, start_date, end_date, budget, spent, progress, status)")
          .eq("id", invitation.consultation_id)
          .single(),
        supabaseAdmin
          .from("subcontractor_consultation_documents")
          .select("document:documents(id, name, category, file_url, created_at)")
          .eq("consultation_id", invitation.consultation_id),
        supabaseAdmin
          .from("subcontractor_offers")
          .select("*, document:documents(id, name, file_url, created_at), supplier:suppliers(id, name)")
          .eq("consultation_id", invitation.consultation_id)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("subcontractor_messages")
          .select("id, sender_type, sender_name, content, created_at, is_read")
          .eq("invitation_id", invitation.id)
          .order("created_at", { ascending: true }),
      ]);

    if (!consultation) return NextResponse.json({ error: "Consultation introuvable" }, { status: 404 });

    return NextResponse.json({
      invitation: {
        id: invitation.id,
        status: invitation.status,
        sent_at: invitation.sent_at,
        last_visited_at: invitation.last_visited_at,
      },
      supplier: supplierData || null,
      consultation,
      documents: (docs || []).map((d: any) => d.document).filter(Boolean),
      offers: offers || [],
      messages: messages || [],
    });
  } catch (err: any) {
    console.error("Subcontractor portal GET error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const supabaseAdmin = createAdminClient();
    const { token } = await params;
    const { content, sender_name } = await request.json();

    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: "Message requis" }, { status: 400 });
    }

    const { data: invitation, error: invError } = await supabaseAdmin
      .from("subcontractor_invitations")
      .select("*")
      .eq("access_token", token)
      .single();

    if (invError || !invitation) {
      return NextResponse.json({ error: "Invitation introuvable" }, { status: 404 });
    }

    const { data: consultation } = await supabaseAdmin
      .from("subcontractor_consultations")
      .select("company_id")
      .eq("id", invitation.consultation_id)
      .single();

    const { data: msg, error: msgError } = await supabaseAdmin
      .from("subcontractor_messages")
      .insert({
        company_id: consultation?.company_id || "",
        consultation_id: invitation.consultation_id,
        invitation_id: invitation.id,
        sender_type: "supplier",
        sender_name: sender_name || null,
        content: String(content).trim(),
      })
      .select()
      .single();

    if (msgError) throw msgError;

    return NextResponse.json({ success: true, message: msg });
  } catch (err: any) {
    console.error("Subcontractor portal POST error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

