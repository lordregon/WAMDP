import type { AuthenticatedUser } from "@/models/auth";
import { apiClient, ensureDevSessionIfConfigured, setAccessToken } from "./api";

export const authService = {
  async bootstrapDevSession(): Promise<boolean> {
    return ensureDevSessionIfConfigured();
  },

  async fetchCurrentUser(): Promise<AuthenticatedUser> {
    return apiClient.get<AuthenticatedUser>("/auth/me");
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post("/auth/logout");
    } catch {
      // Clear local credentials even if the server is offline.
    }
    setAccessToken(null);
  },
};
