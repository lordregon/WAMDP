/**
 * API client (#131) — the structure only.
 *
 * The base URL comes from the environment (`EXPO_PUBLIC_API_URL`, e.g. `http://192.168.1.20:8084` on a
 * device, `http://10.0.2.2:8084` on the Android emulator). The one method exposed answers with demo data
 * so the screens can show a "connected" state; the real calls, the bearer token and the refresh-on-401
 * arrive with the backend-integration issue.
 */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:8084";

export interface ApiHealth {
  status: "ok" | "degraded";
  database: "ok" | "unknown";
  /** True while the client is a stub: the screens label the data as demo data. */
  demo: boolean;
}

export const apiClient = {
  baseUrl: API_BASE_URL,

  /** TODO(#132): `GET /health` with the session token. */
  async getHealth(): Promise<ApiHealth> {
    return { status: "ok", database: "ok", demo: true };
  },
};
