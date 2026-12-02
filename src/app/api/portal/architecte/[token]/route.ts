import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

async function getPortalByToken(token: string) {
  const supabase = createAdminClient();
  const { data: portal, error } = await supabase
    .from("architect_portals")
    .select(
      "id, company_id, project_id, architect_name, email, access_token, status, settings, visit_count, last_visited_at, created_at, project:projects(id, name)"
    )
    .eq("access_token", token)
    .single();

  if (error || !portal) return { portal: null as any, error };
  return { portal, error: null as any };
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const supabase = createAdminClient();

    const { portal, error } = await getPortalByToken(token);
    if (error || !portal) {
      return NextResponse.json({ error: "Portail introuvable" }, { status: 404 });
    }
    if (portal.status !== "actif") {
      return NextResponse.json({ error: "Portail inactif" }, { status: 403 });
    }

    // Touch portal metrics (best-effort)
    try {
      await supabase
        .from("architect_portals")
        .update({
          last_visited_at: new Date().toISOString(),
          visit_count: (portal as any).visit_count ? (portal as any).visit_count + 1 : 1,
        })
        .eq("id", portal.id);
    } catch {
      // ignore
    }

    const settings = ((portal as any).settings || {}) as Record<string, unknown>;
    const showHistory = settings.show_history === true;

    const selectFields = "id, reference, subject, status, issue_date, due_date, total_ttc, architect_status, architect_required, architect_comment, architect_validated_at, architect_validated_by, created_at, client:clients(first_name, last_name, company_name)";

    const [pendingRes, historyRes] = await Promise.all([
      supabase
        .from("factures")
        .select(selectFields)
        .eq("company_id", portal.company_id)
        .eq("architect_required", true)
        .eq("architect_portal_id", portal.id)
        .eq("architect_status", "pending")
        .order("created_at", { ascending: false })
        .limit(50),
      showHistory
        ? supabase
            .from("factures")
            .select(selectFields)
            .eq("company_id", portal.company_id)
            .eq("architect_required", true)
            .eq("architect_portal_id", portal.id)
            .in("architect_status", ["approved", "rejected"])
            .order("created_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    if (pendingRes.error) throw pendingRes.error;
    if (historyRes.error) throw historyRes.error;

    return NextResponse.json({
      portal: {
        id: portal.id,
        status: portal.status,
        architect_name: portal.architect_name,
        email: portal.email,
        project: (portal as any).project || null,
        settings: { showHistory },
        created_at: portal.created_at,
      },
      factures_pending: pendingRes.data || [],
      factures_history: historyRes.data || [],
    });
  } catch (err: any) {
    console.error("Architect portal GET error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const supabase = createAdminClient();

    const { facture_id, status, comment, validated_by } = await request.json();

    if (!facture_id || !status) {
      return NextResponse.json({ error: "facture_id and status are required" }, { status: 400 });
    }
    if (status !== "approved" && status !== "rejected") {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const { portal, error } = await getPortalByToken(token);
    if (error || !portal) {
      return NextResponse.json({ error: "Portail introuvable" }, { status: 404 });
    }
    if (portal.status !== "actif") {
      return NextResponse.json({ error: "Portail inactif" }, { status: 403 });
    }

    // Ensure invoice is assigned to this portal and pending
    const { data: facture, error: fErr } = await supabase
      .from("factures")
      .select("id, company_id, project_id, architect_required, architect_status, architect_portal_id, reference")
      .eq("id", facture_id)
      .eq("company_id", portal.company_id)
      .eq("architect_required", true)
      .eq("architect_status", "pending")
      .eq("architect_portal_id", portal.id)
      .single();

    if (fErr || !facture) {
      return NextResponse.json({ error: "Facture introuvable ou non assignée" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const who = String(validated_by || portal.architect_name || "Architecte").trim();
    const c = comment ? String(comment).trim() : null;

    const { error: vErr } = await supabase
      .from("architect_validations")
      .insert({
        company_id: portal.company_id,
        project_id: facture.project_id,
        facture_id: facture.id,
        portal_id: portal.id,
        status,
        comment: c,
        validated_by: who,
        validated_at: now,
      } as any);

    if (vErr) throw vErr;

    const { error: uErr } = await supabase
      .from("factures")
      .update({
        architect_status: status,
        architect_validated_at: now,
        architect_validated_by: who,
        architect_comment: c,
        architect_portal_id: portal.id,
      } as any)
      .eq("id", facture.id);

    if (uErr) throw uErr;

    return NextResponse.json({ success: true, reference: facture.reference });
  } catch (err: any) {
    console.error("Architect portal POST error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

