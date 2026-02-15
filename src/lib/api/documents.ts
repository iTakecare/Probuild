import { createClient } from "@/lib/supabase/client";
import type { Document, DocumentInsert, Folder, DocumentFilters, PaginatedResult } from "@/lib/types";

const supabase = createClient();

export async function getDocuments(
  companyId: string,
  filters: DocumentFilters = {}
): Promise<PaginatedResult<Document>> {
  const { folder_id, project_id, category, search, page = 1, limit = 30 } = filters;

  let query = supabase
    .from("documents")
    .select("*", { count: "exact" })
    .eq("company_id", companyId);

  if (folder_id) query = query.eq("folder_id", folder_id);
  if (project_id) query = query.eq("project_id", project_id);
  if (category) query = query.eq("category", category);
  if (search) query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);

  query = query.order("created_at", { ascending: false });
  query = query.range((page - 1) * limit, page * limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    data: (data || []) as Document[],
    count: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export async function getFolders(companyId: string, parentId?: string | null): Promise<Folder[]> {
  let query = supabase
    .from("folders")
    .select("*")
    .eq("company_id", companyId)
    .order("name");

  if (parentId === null || parentId === undefined) {
    query = query.is("parent_id", null);
  } else {
    query = query.eq("parent_id", parentId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Folder[];
}

export async function createFolder(data: { company_id: string; name: string; parent_id?: string; project_id?: string }): Promise<Folder> {
  const { data: folder, error } = await supabase
    .from("folders")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return folder as Folder;
}

export async function uploadDocument(
  companyId: string,
  file: File,
  metadata: {
    folder_id?: string;
    project_id?: string;
    category?: string;
    uploaded_by?: string;
  }
): Promise<Document> {
  const filePath = `${companyId}/${Date.now()}_${file.name}`;

  // Upload to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from("documents")
    .upload(filePath, file);

  if (uploadError) throw uploadError;

  // Get public URL
  const { data: urlData } = supabase.storage
    .from("documents")
    .getPublicUrl(filePath);

  // Create document record
  const { data: doc, error } = await supabase
    .from("documents")
    .insert({
      company_id: companyId,
      name: file.name,
      file_path: filePath,
      file_url: urlData.publicUrl,
      file_size: file.size,
      mime_type: file.type,
      ...metadata,
    })
    .select()
    .single();

  if (error) throw error;
  return doc as Document;
}

export async function deleteDocument(id: string, filePath: string): Promise<void> {
  // Delete from storage
  await supabase.storage.from("documents").remove([filePath]);

  // Delete record
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) throw error;
}

export async function getFolderCounts(companyId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("documents")
    .select("category")
    .eq("company_id", companyId);

  if (error) throw error;

  const counts: Record<string, number> = {};
  (data || []).forEach((d) => {
    const cat = d.category || "autre";
    counts[cat] = (counts[cat] || 0) + 1;
  });

  return counts;
}
