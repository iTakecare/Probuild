import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createAdminClient } from "@/lib/supabase/admin";
import { ReportDocument } from "@/lib/pdf/report-template";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = createAdminClient();

    const { data: report, error: rErr } = await supabase
      .from("reports")
      .select("*, project:projects(*)")
      .eq("id", id)
      .single();

    if (rErr || !report) {
      return NextResponse.json({ error: "Rapport introuvable" }, { status: 404 });
    }

    const { data: company, error: cErr } = await supabase
      .from("companies")
      .select("*")
      .eq("id", (report as any).company_id)
      .single();
    if (cErr || !company) {
      return NextResponse.json({ error: "Entreprise non trouvee" }, { status: 404 });
    }

    const element = <ReportDocument report={report as any} company={company as any} />;
    const pdfBuffer = await renderToBuffer(element as any);
    const uint8Array = new Uint8Array(pdfBuffer);

    const download = request.nextUrl.searchParams.get("download") === "true";
    const disposition = download
      ? `attachment; filename="rapport-${String(id).slice(0, 8)}.pdf"`
      : `inline; filename="rapport-${String(id).slice(0, 8)}.pdf"`;

    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": disposition,
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("Report PDF generation error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la generation du PDF", details: error.message },
      { status: 500 }
    );
  }
}

