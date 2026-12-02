import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

function getBaseUrl(request: NextRequest): string {
  // Use NEXT_PUBLIC_APP_URL if available, otherwise build from headers
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "localhost:3000";
  const protocol = request.headers.get("x-forwarded-proto") || "https";
  return `${protocol}://${host}`;
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createAdminClient();
    const baseUrl = getBaseUrl(request);
    const userId = request.nextUrl.searchParams.get("userId");
    const email = request.nextUrl.searchParams.get("email");
    const role = request.nextUrl.searchParams.get("role");

    if (!userId || !role) {
      return NextResponse.redirect(`${baseUrl}/login`);
    }

    let redirectPath = "/login";

    if (role === "client") {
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
          redirectPath = `/portal/${portal.access_token}`;
        }
      }
    } else if (role === "architecte") {
      const { data: portal } = await supabase
        .from("architect_portals")
        .select("access_token")
        .eq("email", email?.toLowerCase().trim())
        .eq("status", "actif")
        .single();

      if (portal?.access_token) {
        redirectPath = `/portal/architecte/${portal.access_token}`;
      } else {
        const { data: anyPortal } = await supabase
          .from("architect_portals")
          .select("access_token")
          .eq("status", "actif")
          .limit(1)
          .single();
        if (anyPortal?.access_token) {
          redirectPath = `/portal/architecte/${anyPortal.access_token}`;
        }
      }
    } else if (role === "subcontractor") {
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
          redirectPath = `/portal/st/${inv.access_token}`;
        }
      }
    }

    return NextResponse.redirect(`${baseUrl}${redirectPath}`);
  } catch (e: any) {
    console.error("Portal redirect-page error:", e);
    const baseUrl = getBaseUrl(request);
    return NextResponse.redirect(`${baseUrl}/login`);
  }
}
