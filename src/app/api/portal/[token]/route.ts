import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;

    const { data: portal, error } = await supabaseAdmin
      .from("client_portals")
      .select(
        "id, company_id, project_id, client_id, access_token, status, settings, visit_count, last_visited_at, created_at, client:clients(first_name, last_name, company_name), project:projects(id, name, progress, start_date, end_date, budget, spent)"
      )
      .eq("access_token", token)
      .single();

    if (error || !portal) {
      return NextResponse.json({ error: "Portail introuvable" }, { status: 404 });
    }

    // Touch portal metrics (best-effort)
    try {
      await supabaseAdmin
        .from("client_portals")
        .update({
          last_visited_at: new Date().toISOString(),
          visit_count: (portal as any).visit_count ? (portal as any).visit_count + 1 : 1,
        })
        .eq("id", portal.id);
    } catch {
      // ignore
    }

    const settings = ((portal as any).settings || {}) as Record<string, unknown>;
    const project = (portal as any).project || null;

    const showPhotos = settings.show_photos !== false;
    const showDocuments = settings.show_documents !== false;
    const showProgress = settings.show_progress !== false;
    const showBudget = settings.show_budget === true;

    const [tasksRes, facturesRes, docsRes, photosRes, messagesRes] = await Promise.all([
      project
        ? supabaseAdmin
            .from("tasks")
            .select("id, title, status, due_date")
            .eq("project_id", project.id)
            .order("due_date", { ascending: true, nullsFirst: false })
            .limit(10)
        : Promise.resolve({ data: [], error: null } as any),
      project && showBudget
        ? supabaseAdmin
            .from("factures")
            .select("id, reference, subject, status, issue_date, due_date, total_ttc, amount_paid, amount_remaining")
            .eq("project_id", project.id)
            .order("due_date", { ascending: true, nullsFirst: false })
        : Promise.resolve({ data: [], error: null } as any),
      project && showDocuments
        ? supabaseAdmin
            .from("documents")
            .select("id, name, category, file_url, created_at")
            .eq("project_id", project.id)
            .order("created_at", { ascending: false })
            .limit(12)
        : Promise.resolve({ data: [], error: null } as any),
      project && showPhotos
        ? supabaseAdmin
            .from("documents")
            .select("id, name, category, file_url, created_at")
            .eq("project_id", project.id)
            .eq("category", "photo")
            .order("created_at", { ascending: false })
            .limit(12)
        : Promise.resolve({ data: [], error: null } as any),
      supabaseAdmin
        .from("portal_messages")
        .select("id, sender_type, sender_name, content, created_at, is_read")
        .eq("portal_id", portal.id)
        .order("created_at", { ascending: true }),
    ]);

    if (tasksRes.error) throw tasksRes.error;
    if (facturesRes.error) throw facturesRes.error;
    if (docsRes.error) throw docsRes.error;
    if (photosRes.error) throw photosRes.error;
    if (messagesRes.error) throw messagesRes.error;

    const factures = (facturesRes.data || []) as any[];
    const totalInvoiced = factures.reduce((sum, f) => sum + (Number(f.total_ttc) || 0), 0);
    const totalPaid = factures.reduce((sum, f) => sum + (Number(f.amount_paid) || 0), 0);

    return NextResponse.json({
      portal: {
        id: portal.id,
        status: portal.status,
        settings: { showPhotos, showDocuments, showProgress, showBudget },
        created_at: portal.created_at,
      },
      client: (portal as any).client || null,
      project: project
        ? {
            id: project.id,
            name: project.name,
            progress: showProgress ? project.progress : null,
            start_date: project.start_date,
            end_date: project.end_date,
            budget: showBudget ? project.budget : null,
            spent: showBudget ? project.spent : null,
          }
        : null,
      finances: showBudget
        ? {
            total_invoiced: totalInvoiced,
            total_paid: totalPaid,
            total_remaining: totalInvoiced - totalPaid,
          }
        : null,
      factures: showBudget ? factures : [],
      tasks: tasksRes.data || [],
      documents: docsRes.data || [],
      photos: photosRes.data || [],
      messages: messagesRes.data || [],
    });
  } catch (err: any) {
    console.error("Portal GET error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const { sender_name, content } = await request.json();

    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: "Message requis" }, { status: 400 });
    }

    const { data: portal, error } = await supabaseAdmin
      .from("client_portals")
      .select("id, status")
      .eq("access_token", token)
      .single();

    if (error || !portal) {
      return NextResponse.json({ error: "Portail introuvable" }, { status: 404 });
    }
    if (portal.status !== "actif") {
      return NextResponse.json({ error: "Portail inactif" }, { status: 403 });
    }

    const { data: msg, error: msgError } = await supabaseAdmin
      .from("portal_messages")
      .insert({
        portal_id: portal.id,
        sender_type: "client",
        sender_name: sender_name || null,
        content: String(content).trim(),
      })
      .select()
      .single();

    if (msgError) throw msgError;

    return NextResponse.json({ success: true, message: msg });
  } catch (err: any) {
    console.error("Portal POST error:", err);
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}
