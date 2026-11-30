import type { ListSpacesParams, PaginatedSpaces } from "@/models/space";
import { apiClient } from "./api";

export const spaceService = {
  /**
   * Lists the spaces the signed-in user may see. The visibility rule is applied
   * by the API (§4.7, #99); the app never filters spaces itself.
   */
  async listSpaces(
    params: ListSpacesParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedSpaces> {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    const search = params.search?.trim();
    if (search) query.set("search", search);
    const qs = query.toString();
    return apiClient.get<PaginatedSpaces>(
      `/documents/spaces${qs ? `?${qs}` : ""}`,
      { signal },
    );
  },
};
