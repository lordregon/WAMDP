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
  schoolId?: string;
  createdAt?: string;
  updatedAt?: string;
}
