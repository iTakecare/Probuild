import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Supabase server is not configured" }, { status: 500 });
    }

    const body = await request.json();
    const { company_id, name, email, phone, message, source_page } = body || {};

    if (!company_id) return NextResponse.json({ error: "company_id is required" }, { status: 400 });
    if (!name || !String(name).trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
    if (!message || !String(message).trim()) return NextResponse.json({ error: "message is required" }, { status: 400 });

    const payload = {
      company_id,
      name: String(name).trim(),
      email: email ? String(email).trim() : null,
      phone: phone ? String(phone).trim() : null,
      message: String(message).trim(),
      source_page: source_page ? String(source_page).trim() : null,
      status: "nouveau",
    };

    const { data: lead, error } = await supabaseAdmin
      .from("website_leads")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      console.error("Lead insert error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, lead_id: lead?.id });
  } catch (e: any) {
    console.error("Lead API error:", e);
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

