import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const { devis_id } = await request.json();

    if (!devis_id) {
      return NextResponse.json({ error: "devis_id is required" }, { status: 400 });
    }

    // Fetch devis
    const { data: devis, error: devisError } = await supabaseAdmin
      .from("devis")
      .select("*")
      .eq("id", devis_id)
      .single();

    if (devisError || !devis) {
      return NextResponse.json({ error: "Devis not found" }, { status: 404 });
    }

    // Fetch devis items
    const { data: items } = await supabaseAdmin
      .from("devis_items")
      .select("*")
      .eq("devis_id", devis_id)
      .order("position");

    // Generate facture reference
    const { data: refData } = await supabaseAdmin
      .rpc("generate_reference", {
        p_company_id: devis.company_id,
        p_type: "facture",
      });

    const reference = refData || `FAC-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 999) + 1).padStart(3, "0")}`;

    // Generate structured communication
    const randomNum = Math.floor(Math.random() * 10000000000).toString().padStart(10, "0");
    const structuredComm = `+++${randomNum.slice(0,3)}/${randomNum.slice(3,7)}/${randomNum.slice(7)}+++`;

    // Calculate due date (30 days from now by default)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 30);

    // Create facture
    const { data: facture, error: factureError } = await supabaseAdmin
      .from("factures")
      .insert({
        company_id: devis.company_id,
        client_id: devis.client_id,
        devis_id: devis.id,
        project_id: devis.project_id,
        reference,
        type: "facture",
        status: "brouillon",
        subject: devis.subject,
        notes: devis.notes,
        conditions: devis.conditions,
        tva_rate: devis.tva_rate,
        subtotal: devis.subtotal,
        discount_percent: devis.discount_percent,
        discount_amount: devis.discount_amount,
        tva_amount: devis.tva_amount,
        total_ttc: devis.total_ttc,
        amount_paid: 0,
        amount_remaining: devis.total_ttc,
        structured_communication: structuredComm,
        payment_terms_days: 30,
        due_date: dueDate.toISOString().slice(0, 10),
      })
      .select()
      .single();

    if (factureError || !facture) {
      console.error("Facture creation error:", factureError);
      return NextResponse.json({ error: "Failed to create facture" }, { status: 500 });
    }

    // Copy devis items to facture items
    if (items && items.length > 0) {
      const factureItems = items.map((item: any) => ({
        facture_id: facture.id,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.unit_price,
        total: item.total,
        position: item.position,
        category: item.category,
      }));

      const { error: itemsError } = await supabaseAdmin
        .from("facture_items")
        .insert(factureItems);

      if (itemsError) {
        console.error("Facture items error:", itemsError);
      }
    }

    return NextResponse.json({
      success: true,
      facture_id: facture.id,
      reference: facture.reference,
    });
  } catch (err: any) {
    console.error("Convert error:", err);
    return NextResponse.json({ error: err.message || "Conversion failed" }, { status: 500 });
  }
}
