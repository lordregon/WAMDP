import { Tabs } from "expo-router";
import { BookOpen, Bookmark, MessageSquare, Upload, User } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { useSession } from "@/services/auth/session-provider";

/**
 * The tab bar (#131): five destinations at most, filtered by the session's permissions —
 * a guest sees Chat and Profile, a student adds Library and Saved, staff with `documents:manage` adds
 * Import. Hidden screens stay declared with `href: null` so the file exists but has no tab.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { can } = useSession();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: FONTS.brand, fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="chat/index"
        options={{
          title: t.tabs.chat,
          tabBarIcon: ({ color }) => <Icon icon={MessageSquare} style={{ width: 22, height: 22, color }} />,
        }}
      />
      <Tabs.Screen
        name="library/index"
        options={{
          title: t.tabs.library,
          href: can("documents:read") ? undefined : null,
          tabBarIcon: ({ color }) => <Icon icon={BookOpen} style={{ width: 22, height: 22, color }} />,
        }}
      />
      <Tabs.Screen
        name="import/index"
        options={{
          title: t.tabs.import,
          href: can("import:use") ? undefined : null,
          tabBarIcon: ({ color }) => <Icon icon={Upload} style={{ width: 22, height: 22, color }} />,
        }}
      />
      <Tabs.Screen
        name="saved/index"
        options={{
          title: t.tabs.saved,
          href: can("answers:save") ? undefined : null,
          tabBarIcon: ({ color }) => <Icon icon={Bookmark} style={{ width: 22, height: 22, color }} />,
        }}
      />
      <Tabs.Screen
        name="profile/index"
        options={{
          title: t.tabs.profile,
          tabBarIcon: ({ color }) => <Icon icon={User} style={{ width: 22, height: 22, color }} />,
        }}
      />
    </Tabs>
  );
}
