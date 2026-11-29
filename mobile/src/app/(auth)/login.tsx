import { useRouter } from "expo-router";

import { LoginView } from "@/views/auth/login-view";

/** Sign-in route (#131): the screen is visual only, the Google button opens the tabs. */
export default function LoginRoute() {
  const router = useRouter();
  // The view keeps its own layout; navigation is decided here so the view stays presentation-only.
  return <LoginView onContinue={() => router.replace("/chat")} />;
}
