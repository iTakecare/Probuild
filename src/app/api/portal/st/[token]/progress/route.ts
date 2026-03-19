import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function clampProgress(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const body = await request.json();
    const progressRaw = Number(body?.progress);
    const note = body?.note ? String(body.note).trim() : "";

    if (!Number.isFinite(progressRaw)) {
      return NextResponse.json({ error: "progress est requis" }, { status: 400 });
    }
    const progress = clampProgress(progressRaw);

    const { data: invitation, error: invError } = await supabaseAdmin
      .from("subcontractor_invitations")
      .select("id, status, company_id, consultation_id, expires_at")
      .eq("access_token", token)
      .single();

    if (invError || !invitation) {
      return NextResponse.json({ error: "Invitation introuvable" }, { status: 404 });
    }

    if ((invitation as any).expires_at && new Date((invitation as any).expires_at) < new Date()) {
      try {
        await supabaseAdmin
          .from("subcontractor_invitations")
          .update({ status: "expired" })
          .eq("id", (invitation as any).id);
      } catch {
        // ignore
      }
      return NextResponse.json({ error: "Invitation expirée" }, { status: 403 });
    }

    if ((invitation as any).status === "expired") {
      return NextResponse.json({ error: "Invitation expirée" }, { status: 403 });
    }

    const { data: consultation, error: cErr } = await supabaseAdmin
      .from("subcontractor_consultations")
      .select("id, company_id, project_id, lot_id")
      .eq("id", (invitation as any).consultation_id)
      .single();
    if (cErr || !consultation) {
      return NextResponse.json({ error: "Consultation introuvable" }, { status: 404 });
    }

    const phaseStatus = progress >= 100 ? "completed" : progress > 0 ? "in_progress" : "pending";

    const { error: pErr } = await supabaseAdmin
      .from("project_phases")
      .update({ progress, status: phaseStatus })
      .eq("id", (consultation as any).lot_id);
    if (pErr) throw pErr;

    // Trace in subcontractor messages (best-effort)
    try {
      await supabaseAdmin.from("subcontractor_messages").insert({
        company_id: (consultation as any).company_id,
        consultation_id: (consultation as any).id,
        invitation_id: (invitation as any).id,
        sender_type: "supplier",
        sender_name: null,
        content: `Mise à jour avancement: ${progress}%${note ? `\n\nNote: ${note}` : ""}`,
      });
    } catch {
      // ignore
    }

    return NextResponse.json({ success: true, progress, status: phaseStatus });
  } catch (err: any) {
    console.error("Subcontractor progress POST error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

