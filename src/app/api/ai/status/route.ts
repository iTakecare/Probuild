import { NextResponse } from "next/server";

export async function GET() {
  const hasAnthropicKey = !!process.env.ANTHROPIC_API_KEY;
  const hasSupabase = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

  return NextResponse.json({
    provider: "anthropic",
    enabled: hasAnthropicKey && hasSupabase,
    has_anthropic_key: hasAnthropicKey,
    has_supabase_service_role: hasSupabase,
  });
}

