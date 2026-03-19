import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createAdminClient } from "@/lib/supabase/admin";
import { FactureDocument } from "@/lib/pdf/facture-template";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string; facture_id: string }> }
) {
  try {
    const { token, facture_id } = await params;
    const supabase = createAdminClient();

    const { data: portal, error: pErr } = await supabase
      .from("architect_portals")
      .select("id, company_id, project_id, status")
      .eq("access_token", token)
      .single();
    if (pErr || !portal) {
      return NextResponse.json({ error: "Portail introuvable" }, { status: 404 });
    }
    if ((portal as any).status !== "actif") {
      return NextResponse.json({ error: "Portail inactif" }, { status: 403 });
    }

    // Fetch facture (must belong to company and be assigned to this portal)
    const { data: factureRaw, error: fErr } = await supabase
      .from("factures")
      .select("*, client:clients(*)")
      .eq("id", facture_id)
      .eq("company_id", (portal as any).company_id)
      .eq("architect_required", true)
      .eq("architect_portal_id", (portal as any).id)
      .single();
    if (fErr || !factureRaw) {
      return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
    }

    // Optional extra guard: if portal is scoped to project, ensure match
    if ((portal as any).project_id && (factureRaw as any).project_id !== (portal as any).project_id) {
      return NextResponse.json({ error: "Acces refuse" }, { status: 403 });
    }

    // Fetch items separately (avoids Supabase relation type issues)
    const { data: items } = await supabase
      .from("facture_items")
      .select("*")
      .eq("facture_id", facture_id)
      .order("position", { ascending: true });

    // Fetch payments separately
    const { data: payments } = await supabase
      .from("payments")
      .select("*")
      .eq("facture_id", facture_id)
      .order("date", { ascending: true });

    // Fetch linked devis reference if any
    let devisRef = null;
    if ((factureRaw as any).devis_id) {
      const { data: devisData } = await supabase
        .from("devis")
        .select("reference")
        .eq("id", (factureRaw as any).devis_id)
        .single();
      devisRef = devisData;
    }

    // Fetch company info
    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("*")
      .eq("id", (factureRaw as any).company_id)
      .single();
    if (companyError || !company) {
      return NextResponse.json({ error: "Entreprise non trouvee" }, { status: 404 });
    }

    const facture = factureRaw as any;

    const element = (
      <FactureDocument
        facture={{
          id: facture.id,
          reference: facture.reference,
          type: facture.type || "facture",
          subject: facture.subject,
          description: facture.description,
          status: facture.status,
          issue_date: facture.issue_date,
          due_date: facture.due_date,
          subtotal: facture.subtotal,
          discount_percent: facture.discount_percent,
          discount_amount: facture.discount_amount,
          tva_rate: facture.tva_rate,
          tva_amount: facture.tva_amount,
          total_ttc: facture.total_ttc,
          amount_paid: facture.amount_paid,
          amount_remaining: facture.amount_remaining,
          structured_communication: facture.structured_communication,
          notes: facture.notes,
          conditions: facture.conditions,
          devis_id: facture.devis_id,
          paid_at: facture.paid_at,
          client: facture.client,
          devis: devisRef,
          items: (items || []).map((item: any) => ({
            position: item.position,
            category: item.category,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unit_price: item.unit_price,
            total: item.total,
            tva_rate: item.tva_rate,
          })),
          payments: (payments || []).map((p: any) => ({
            id: p.id,
            amount: p.amount,
            date: p.date,
            method: p.method,
            reference: p.reference,
          })),
        }}
        company={company as any}
      />
    );

    const pdfBuffer = await renderToBuffer(element as any);
    const uint8Array = new Uint8Array(pdfBuffer);

    const download = request.nextUrl.searchParams.get("download") === "true";
    const disposition = download
      ? `attachment; filename="${facture.reference || "facture"}.pdf"`
      : `inline; filename="${facture.reference || "facture"}.pdf"`;

    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": disposition,
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("Architect portal PDF error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la generation du PDF", details: error.message },
      { status: 500 }
    );
  }
}

