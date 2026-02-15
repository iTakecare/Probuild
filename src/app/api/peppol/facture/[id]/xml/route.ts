import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateUblInvoiceXml } from "@/lib/peppol/ubl";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const { data: facture, error: fErr } = await supabase
      .from("factures")
      .select("*, client:clients(*)")
      .eq("id", id)
      .single();
    if (fErr || !facture) {
      return NextResponse.json({ error: "Facture non trouvee" }, { status: 404 });
    }

    const { data: items, error: iErr } = await supabase
      .from("facture_items")
      .select("*")
      .eq("facture_id", id)
      .order("position", { ascending: true });
    if (iErr) throw iErr;

    const { data: company, error: cErr } = await supabase
      .from("companies")
      .select("*")
      .eq("id", facture.company_id)
      .single();
    if (cErr || !company) {
      return NextResponse.json({ error: "Entreprise non trouvee" }, { status: 404 });
    }

    const xml = generateUblInvoiceXml({
      facture: {
        reference: (facture as any).reference || "FACTURE",
        type: (facture as any).type || "facture",
        subject: (facture as any).subject || "",
        issue_date: (facture as any).issue_date,
        due_date: (facture as any).due_date,
        subtotal: Number((facture as any).subtotal || 0),
        discount_percent: Number((facture as any).discount_percent || 0),
        discount_amount: Number((facture as any).discount_amount || 0),
        tva_rate: Number((facture as any).tva_rate || 0),
        tva_amount: Number((facture as any).tva_amount || 0),
        total_ttc: Number((facture as any).total_ttc || 0),
        structured_communication: (facture as any).structured_communication || null,
      },
      company: {
        name: company.name,
        legal_name: (company as any).legal_name,
        tva_number: (company as any).tva_number,
        address: (company as any).address,
        postal_code: (company as any).postal_code,
        city: (company as any).city,
        country: (company as any).country,
        email: (company as any).email,
        phone: (company as any).phone,
        iban: (company as any).iban,
        bic: (company as any).bic,
      },
      client: {
        name: (facture as any).client
          ? `${(facture as any).client.first_name || ""} ${(facture as any).client.last_name || ""}`.trim()
          : "Client",
        legal_name: (facture as any).client?.company_name || null,
        tva_number: (facture as any).client?.tva_number || null,
        address: (facture as any).client?.address || null,
        postal_code: (facture as any).client?.postal_code || null,
        city: (facture as any).client?.city || null,
        country: (facture as any).client?.country || null,
        email: (facture as any).client?.email || null,
        phone: (facture as any).client?.phone || (facture as any).client?.mobile || null,
      },
      items: (items || []).map((it: any) => ({
        position: it.position,
        category: it.category,
        description: it.description,
        quantity: Number(it.quantity || 0),
        unit: it.unit || "pce",
        unit_price: Number(it.unit_price || 0),
        tva_rate: it.tva_rate ?? null,
      })),
    });

    const download = request.nextUrl.searchParams.get("download") === "true";
    const disposition = download
      ? `attachment; filename="${(facture as any).reference || "facture"}.xml"`
      : `inline; filename="${(facture as any).reference || "facture"}.xml"`;

    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": disposition,
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (err: any) {
    console.error("UBL export error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

