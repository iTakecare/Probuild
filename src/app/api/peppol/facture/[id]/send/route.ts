import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateUblInvoiceXml } from "@/lib/peppol/ubl";

export const runtime = "nodejs";

function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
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

    // Gating: architect validation required before Peppol
    if ((facture as any).architect_required && (facture as any).architect_status !== "approved") {
      return NextResponse.json({ error: "Validation architecte requise avant envoi Peppol" }, { status: 409 });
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
      .eq("id", (facture as any).company_id)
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

    const now = new Date();
    const reference = sanitizeFileName(String((facture as any).reference || "facture"));
    const filePath = `${(facture as any).company_id}/peppol/factures/${(facture as any).id}/${now.getTime()}_${reference}.xml`;

    const buffer = Buffer.from(xml, "utf8");

    const { error: upErr } = await supabase.storage
      .from("documents")
      .upload(filePath, buffer, { contentType: "application/xml", upsert: true });
    if (upErr) throw upErr;

    const { data: urlData } = supabase.storage.from("documents").getPublicUrl(filePath);

    // Mock provider: we mark as sent immediately and store XML
    const messageId = crypto.randomUUID();
    const { data: tx, error: txErr } = await supabase
      .from("peppol_transmissions")
      .upsert(
        {
          company_id: (facture as any).company_id,
          facture_id: (facture as any).id,
          provider: "mock",
          status: "sent",
          xml_path: filePath,
          xml_url: urlData.publicUrl,
          message_id: messageId,
          request_payload: { generated_at: now.toISOString(), invoice_reference: (facture as any).reference },
          response_payload: { ok: true, provider: "mock", sent_at: now.toISOString(), message_id: messageId },
          error_message: null,
        } as any,
        { onConflict: "company_id,facture_id" }
      )
      .select()
      .single();

    if (txErr) throw txErr;

    return NextResponse.json({ success: true, transmission: tx });
  } catch (err: any) {
    console.error("Peppol send error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

