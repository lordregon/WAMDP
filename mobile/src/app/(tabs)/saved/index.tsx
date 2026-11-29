import { SavedView } from "@/views/saved/saved-view";

/** Saved answers tab: hidden for the roles without `answers:save`. */
export default function SavedTab() {
  return <SavedView />;
}
