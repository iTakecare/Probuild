import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import WebsiteRenderer from "@/components/website/WebsiteRenderer";

export const dynamic = "force-dynamic";

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  );
}

async function load(companyId: string, slug: string) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const supabase = admin();

  const [companyRes, pageRes] = await Promise.all([
    supabase
      .from("companies")
      .select("id, name, logo_url, phone, email")
      .eq("id", companyId)
      .single(),
    supabase
      .from("website_pages")
      .select("id, title, slug, content, meta_title, meta_description, status, views")
      .eq("company_id", companyId)
      .eq("slug", slug)
      .eq("status", "publiee")
      .single(),
  ]);

  if (companyRes.error || pageRes.error || !companyRes.data || !pageRes.data) return null;
  return { company: companyRes.data, page: pageRes.data };
}

export async function generateMetadata({ params }: { params: Promise<{ companyId: string; slug: string }> }) {
  const { companyId, slug } = await params;
  const data = await load(companyId, slug);
  if (!data) return {};
  const title = data.page.meta_title || data.page.title || data.company.name || "BuildFlow";
  const description = data.page.meta_description || `Site de ${data.company.name || "l'entreprise"}`;
  return {
    title,
    description,
  };
}

export default async function PublicWebsitePage({ params }: { params: Promise<{ companyId: string; slug: string }> }) {
  const { companyId, slug } = await params;
  const data = await load(companyId, slug);
  if (!data) notFound();

  // best-effort views increment (non-blocking)
  try {
    const supabase = admin();
    const views = Number((data as any).page.views || 0) + 1;
    await supabase.from("website_pages").update({ views }).eq("id", (data as any).page.id);
  } catch {
    // ignore
  }

  return (
    <WebsiteRenderer
      company={data!.company as any}
      companyId={companyId}
      pageSlug={data!.page.slug}
      blocks={data!.page.content}
    />
  );
}
