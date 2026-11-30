export interface AiModel {
  id: string;
  label: string;
  subtitle?: string;
}

export interface Space {
  id: string;
  name: string;
  description?: string | null;
  language?: string | null;
  privacy?: string;
  schoolId?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Paginated list envelope returned by `GET /documents/spaces`. */
export interface PaginatedSpaces {
  data: Space[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListSpacesParams {
  page?: number;
  limit?: number;
  search?: string;
}
