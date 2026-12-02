import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Public routes that don't require auth
  const isPublicRoute =
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/portal/") ||
    pathname.startsWith("/site/") ||
    pathname.startsWith("/buildflow") ||
    pathname.startsWith("/api/marketing") ||
    pathname.startsWith("/api/site") ||
    pathname.startsWith("/api/portal");

  // If not authenticated and trying to access protected route
  if (!user && !isPublicRoute) {
    // Redirect root to marketing site instead of login
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/buildflow";
      return NextResponse.redirect(url);
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // If authenticated and trying to access auth routes
  if (user && (pathname.startsWith("/login") || pathname.startsWith("/register"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // If authenticated and on root, check if portal user should be redirected
  if (user && pathname === "/") {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = profile?.role;

    if (role === "client" || role === "architecte" || role === "subcontractor") {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `https://${request.headers.get("host")}`;
      const params = new URLSearchParams({
        userId: user.id,
        email: user.email || "",
        role: role,
      });
      return NextResponse.redirect(`${baseUrl}/api/portal/redirect-page?${params.toString()}`);
    }
  }

  return supabaseResponse;
}
