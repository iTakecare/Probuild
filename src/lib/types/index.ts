export * from "./database";

// Pagination
export interface PaginatedResult<T> {
  data: T[];
  count: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Filter types
export interface ClientFilters {
  search?: string;
  status?: string;
  pipeline_stage?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface DevisFilters {
  search?: string;
  status?: string;
  client_id?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface ProjectFilters {
  search?: string;
  status?: string;
  client_id?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface EventFilters {
  start_date: string;
  end_date: string;
  project_id?: string;
  assigned_to?: string;
}

export interface DocumentFilters {
  folder_id?: string;
  project_id?: string;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}
