import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function toDateTime(dateStr: string, hour: number) {
  const d = new Date(`${dateStr}T${String(hour).padStart(2, "0")}:00:00`);
  return d.toISOString();
}

export async function POST(request: NextRequest) {
  try {
    const { offer_id } = await request.json();
    if (!offer_id) {
      return NextResponse.json({ error: "offer_id is required" }, { status: 400 });
    }

    const { data: offer, error: offerError } = await supabaseAdmin
      .from("subcontractor_offers")
      .select("*, lot:project_phases(*), supplier:suppliers(*)")
      .eq("id", offer_id)
      .single();
    if (offerError || !offer) {
      return NextResponse.json({ error: "Offer not found" }, { status: 404 });
    }

    // Update offer statuses (selected / rejected)
    await supabaseAdmin
      .from("subcontractor_offers")
      .update({ status: "rejected" })
      .eq("consultation_id", offer.consultation_id)
      .neq("id", offer.id);

    await supabaseAdmin
      .from("subcontractor_offers")
      .update({ status: "selected" })
      .eq("id", offer.id);

    // Close consultation
    await supabaseAdmin
      .from("subcontractor_consultations")
      .update({ status: "closed" })
      .eq("id", offer.consultation_id);

    // Update lot cost (spent) from selected offer (best-effort)
    const selectedCost = offer.amount_ttc ?? offer.amount_ht ?? null;
    if (selectedCost !== null) {
      await supabaseAdmin
        .from("project_phases")
        .update({ spent: selectedCost })
        .eq("id", offer.lot_id);
    }

    // Activate planning lot: create/update an event (best-effort)
    try {
      const lot = (offer as any).lot;
      const supplier = (offer as any).supplier;
      const title = `Lot: ${lot?.name || "Lot"}${supplier?.name ? ` • ${supplier.name}` : ""}`;

      const startDate = lot?.start_date;
      const endDate = lot?.end_date || lot?.start_date;

      if (startDate) {
        const start_time = toDateTime(startDate, 7);
        const end_time = endDate ? toDateTime(endDate, 18) : new Date(new Date(start_time).getTime() + 60 * 60 * 1000).toISOString();

        await supabaseAdmin.from("events").insert({
          company_id: offer.company_id,
          project_id: offer.project_id,
          title,
          type: "task",
          start_time,
          end_time,
          description: "Evenement cree automatiquement apres selection de l'offre sous-traitant.",
        });
      }
    } catch (e) {
      console.warn("Planning activation failed:", e);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Select offer error:", err);
    return NextResponse.json({ error: err.message || "Failed" }, { status: 500 });
  }
}

