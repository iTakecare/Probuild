import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import crypto from "crypto";

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createAdminClient();
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json({ error: "Email et mot de passe requis" }, { status: 400 });
    }

    const emailLower = email.toLowerCase().trim();
    const passwordHash = hashPassword(password.trim());

    // 1. Check portal_credentials table
    const { data: cred, error: credError } = await supabase
      .from("portal_credentials")
      .select("*")
      .eq("email", emailLower)
      .eq("password_hash", passwordHash)
      .eq("is_active", true)
      .single();

    if (credError || !cred) {
      return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    }

    // 2. Get the portal token based on role
    let token: string | null = null;
    const role = cred.role;

    if (role === "client") {
      const { data: portal } = await supabase
        .from("client_portals")
        .select("access_token")
        .eq("client_id", cred.entity_id)
        .eq("status", "actif")
        .single();
      token = portal?.access_token || null;
    } else if (role === "architecte") {
      const { data: portal } = await supabase
        .from("architect_portals")
        .select("access_token")
        .eq("id", cred.entity_id)
        .eq("status", "actif")
        .single();
      token = portal?.access_token || null;
    } else if (role === "subcontractor") {
      // Try subcontractor_id first, then fallback to supplier_id
      const { data: inv1 } = await supabase
        .from("subcontractor_invitations")
        .select("access_token")
        .eq("subcontractor_id", cred.entity_id)
        .in("status", ["invited", "viewed", "responded"])
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      if (inv1?.access_token) {
        token = inv1.access_token;
      } else {
        const { data: inv2 } = await supabase
          .from("subcontractor_invitations")
          .select("access_token")
          .eq("supplier_id", cred.entity_id)
          .in("status", ["invited", "viewed", "responded"])
          .order("created_at", { ascending: false })
          .limit(1)
          .single();
        token = inv2?.access_token || null;
      }
    }

    if (!token) {
      return NextResponse.json({ error: "Aucun portail actif trouvé pour ce compte" }, { status: 404 });
    }

    // 3. Update last_login
    await supabase
      .from("portal_credentials")
      .update({ last_login: new Date().toISOString() })
      .eq("id", cred.id);

    return NextResponse.json({ role, token, name: cred.display_name });
  } catch (e: any) {
    console.error("Portal auth error:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
