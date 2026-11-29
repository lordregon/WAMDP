import { Redirect } from "expo-router";

/**
 * The app opens on the sign-in screen (#131). Once the authentication issue lands, this checks the
 * session and sends the person to the tabs instead.
 */
export default function Index() {
  return <Redirect href="/login" />;
}
