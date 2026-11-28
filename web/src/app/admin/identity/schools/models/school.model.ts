/** A school as `GET /schools` returns it (SchoolEntity in the API). */
export interface SchoolEntity {
  id: string;
  name: string;
  /** Comma-separated copy of `domains` (legacy field, kept by the API). */
  allowedDomains: string;
  /** Allowed email domains from `school_domains`; empty = the school restricts nothing. */
  domains: string[];
  /** `active` or `deactivated`. */
  status: string;
  settings: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

/** `GET /schools` page (PaginatedSchoolsEntity in the API). */
export interface PaginatedSchools {
  data: SchoolEntity[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SchoolListFilter {
  page?: number;
  limit?: number;
  /** `active` / `deactivated`; omitted (or `ALL`) means every status. */
  status?: string;
  /** Part of the name. */
  search?: string;
}

export const SCHOOL_STATUS_ALL = 'ALL';
export const SCHOOL_STATUS_ACTIVE = 'active';
export const SCHOOL_STATUS_DEACTIVATED = 'deactivated';

/**
 * Body of `POST /schools` (CreateSchoolDto). `allowedDomains` is the comma-separated form the API
 * stores in `schools.allowed_domains` and mirrors into `school_domains`; empty means "no restriction".
 */
export interface CreateSchoolPayload {
  name: string;
  allowedDomains?: string;
  settings?: Record<string, unknown>;
  status?: string;
}

/** Body of `PATCH /schools/{id}` (UpdateSchoolDto): only the fields that are sent are changed. */
export interface UpdateSchoolPayload {
  name?: string;
  allowedDomains?: string;
  settings?: Record<string, unknown>;
}
