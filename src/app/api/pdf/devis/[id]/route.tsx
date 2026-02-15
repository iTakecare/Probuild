import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createAdminClient } from "@/lib/supabase/admin";
import { DevisDocument } from "@/lib/pdf/devis-template";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = createAdminClient();

    // Fetch devis with client
    const { data: devisRaw, error: devisError } = await supabase
      .from("devis")
      .select("*, client:clients(*)")
      .eq("id", id)
      .single();

    if (devisError || !devisRaw) {
      return NextResponse.json(
        { error: "Devis non trouve" },
        { status: 404 }
      );
    }

    // Fetch devis items separately (avoids Supabase relation type issues)
    const { data: items } = await supabase
      .from("devis_items")
      .select("*")
      .eq("devis_id", id)
      .order("position", { ascending: true });

    // Fetch company info
    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("*")
      .eq("id", devisRaw.company_id)
      .single();

    if (companyError || !company) {
      return NextResponse.json(
        { error: "Entreprise non trouvee" },
        { status: 404 }
      );
    }

    const devis = devisRaw as any;

    // Generate PDF using JSX
    const element = (
      <DevisDocument
        devis={{
          id: devis.id,
          reference: devis.reference,
          subject: devis.subject,
          description: devis.description,
          status: devis.status,
          issue_date: devis.issue_date,
          validity_date: devis.validity_date,
          subtotal: devis.subtotal,
          discount_percent: devis.discount_percent,
          discount_amount: devis.discount_amount,
          tva_rate: devis.tva_rate,
          tva_amount: devis.tva_amount,
          total_ttc: devis.total_ttc,
          notes: devis.notes,
          conditions: devis.conditions,
          client: devis.client,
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
        }}
        company={company as any}
      />
    );

    const pdfBuffer = await renderToBuffer(element as any);
    const uint8Array = new Uint8Array(pdfBuffer);

    // Check if we should download or display inline
    const searchParams = request.nextUrl.searchParams;
    const download = searchParams.get("download") === "true";
    const disposition = download
      ? `attachment; filename="${devis.reference || "devis"}.pdf"`
      : `inline; filename="${devis.reference || "devis"}.pdf"`;

    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": disposition,
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("PDF generation error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la generation du PDF", details: error.message },
      { status: 500 }
    );
  }
}
