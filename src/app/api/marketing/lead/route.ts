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
    const { name, company, email, phone, message, source_page } = body || {};

    if (!name || !String(name).trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
    if (!email || !String(email).trim()) return NextResponse.json({ error: "email is required" }, { status: 400 });

    const payload = {
      name: String(name).trim(),
      company: company ? String(company).trim() : null,
      email: String(email).trim(),
      phone: phone ? String(phone).trim() : null,
      message: message ? String(message).trim() : null,
      source_page: source_page ? String(source_page).trim() : null,
      status: "new",
    };

    const { data: lead, error } = await supabaseAdmin.from("marketing_leads").insert(payload).select("id").single();
    if (error) {
      console.error("Marketing lead insert error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, lead_id: lead?.id });
  } catch (e: any) {
    console.error("Marketing lead API error:", e);
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

