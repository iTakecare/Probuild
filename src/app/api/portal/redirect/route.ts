import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  try {
    const supabase = createAdminClient();
    const { userId, email, role: providedRole } = await request.json();

    if (!userId) {
      return NextResponse.json({ redirect: "/" });
    }

    // If role not provided, fetch from user_profiles
    let role = providedRole;
    if (!role) {
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("role")
        .eq("id", userId)
        .single();
      role = profile?.role || "admin";
    }

    // Admin roles go to dashboard
    if (role === "admin" || role === "conducteur" || role === "comptable") {
      return NextResponse.json({ redirect: "/" });
    }

    if (role === "client") {
      // Find by client email in clients table → then find portal
      const { data: client } = await supabase
        .from("clients")
        .select("id")
        .eq("email", email?.toLowerCase().trim())
        .single();

      if (client) {
        const { data: portal } = await supabase
          .from("client_portals")
          .select("access_token")
          .eq("client_id", client.id)
          .eq("status", "actif")
          .single();

        if (portal?.access_token) {
          return NextResponse.json({ redirect: `/portal/${portal.access_token}` });
        }
      }

      // Also try matching client_id = userId (if stored that way)
      const { data: portalDirect } = await supabase
        .from("client_portals")
        .select("access_token")
        .eq("client_id", userId)
        .eq("status", "actif")
        .single();

      if (portalDirect?.access_token) {
        return NextResponse.json({ redirect: `/portal/${portalDirect.access_token}` });
      }
    } else if (role === "architecte") {
      // Find architect portal by email
      const { data: portal } = await supabase
        .from("architect_portals")
        .select("access_token")
        .eq("email", email?.toLowerCase().trim())
        .eq("status", "actif")
        .single();

      if (portal?.access_token) {
        return NextResponse.json({ redirect: `/portal/architecte/${portal.access_token}` });
      }

      // Fallback: any active portal
      const { data: anyPortal } = await supabase
        .from("architect_portals")
        .select("access_token")
        .eq("status", "actif")
        .limit(1)
        .single();

      if (anyPortal?.access_token) {
        return NextResponse.json({ redirect: `/portal/architecte/${anyPortal.access_token}` });
      }
    } else if (role === "subcontractor") {
      // Find by subcontractor email
      const { data: sub } = await supabase
        .from("subcontractors")
        .select("id")
        .eq("email", email?.toLowerCase().trim())
        .single();

      if (sub) {
        const { data: inv } = await supabase
          .from("subcontractor_invitations")
          .select("access_token")
          .eq("subcontractor_id", sub.id)
          .in("status", ["invited", "viewed", "responded"])
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (inv?.access_token) {
          return NextResponse.json({ redirect: `/portal/st/${inv.access_token}` });
        }
      }

      // Fallback: try supplier_id
      const { data: supplier } = await supabase
        .from("suppliers")
        .select("id")
        .eq("email", email?.toLowerCase().trim())
        .single();

      if (supplier) {
        const { data: inv2 } = await supabase
          .from("subcontractor_invitations")
          .select("access_token")
          .eq("supplier_id", supplier.id)
          .in("status", ["invited", "viewed", "responded"])
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (inv2?.access_token) {
          return NextResponse.json({ redirect: `/portal/st/${inv2.access_token}` });
        }
      }
    }

    // Default: dashboard
    return NextResponse.json({ redirect: "/" });
  } catch (e: any) {
    console.error("Portal redirect error:", e);
    return NextResponse.json({ redirect: "/" });
  }
}
