import { Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Check, ChevronRight, Globe, Info, Moon, Smartphone, Sun, Users } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Avatar, ListRow, Segmented } from "@/components/ui/rows";
import { Card, SectionTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { LANGUAGES } from "@/i18n/dictionaries";
import { DEMO_ROLES } from "@/services/permissions";
import { useProfileViewModel } from "@/view-models/profile/use-profile-view-model";
import type { ThemeMode } from "@/theme/tokens";

/**
 * Profile (#131): who is signed in (demo), the rights the screens depend on, and the two preferences of
 * the app — language (FR/EN) and appearance (light/dark/system). Plus the demo role switcher that lets a
 * reviewer see the member, guest, contributor and document-manager variants.
 */
export function ProfileView() {
  const { user, devices, sync, role, setRole, capabilities } = useProfileViewModel();
  const { t, language, setLanguage } = useI18n();
  const { mode, setMode, colors } = useTheme();
  const router = useRouter();

  const themeOptions: { value: ThemeMode; label: string }[] = [
    { value: "system", label: t.profile.themeSystem },
    { value: "light", label: t.profile.themeLight },
    { value: "dark", label: t.profile.themeDark },
  ];

  return (
    <Screen title={t.profile.title}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={user.fullName} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FONTS.brand, fontSize: 18, color: colors.text }} numberOfLines={1}>
              {user.fullName}
            </Text>
            <Text style={{ fontSize: 12.5, color: colors.textMuted }} numberOfLines={1}>
              {user.email}
            </Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              <Badge label={t.roles[user.roleLabelKey]} tone="primary" />
              <Badge label={user.groupName} tone="neutral" />
            </View>
          </View>
        </View>
      </Card>

      <Card padded={false} style={{ marginTop: 12 }}>
        <ListRow
          title={t.groups.title}
          subtitle={t.groups.subtitle}
          left={<Icon icon={Users} style={{ width: 18, height: 18, color: colors.primary }} />}
          right={<Icon icon={ChevronRight} style={{ width: 17, height: 17, color: colors.textMuted }} />}
          onPress={() => router.push("/groups")}
          style={{ borderBottomWidth: 0 }}
        />
      </Card>

      <View style={{ height: 16 }} />
      <SectionTitle>{t.profile.permissions}</SectionTitle>
      <Card padded={false}>
        {capabilities.map((capability) => (
          <ListRow
            key={capability.key}
            title={t.profile[capability.key]}
            right={
              <Icon
                icon={capability.granted ? Check : Info}
                style={{ width: 17, height: 17, color: capability.granted ? colors.success : colors.textMuted }}
              />
            }
          />
        ))}
      </Card>

      <View style={{ height: 16 }} />
      <SectionTitle>{t.profile.language}</SectionTitle>
      <Card>
        <Segmented
          options={LANGUAGES.map((item) => ({ value: item.code, label: `${item.short} · ${item.label}` }))}
          value={language}
          onChange={setLanguage}
        />
      </Card>

      <View style={{ height: 16 }} />
      <SectionTitle>{t.profile.theme}</SectionTitle>
      <Card>
        <Segmented options={themeOptions} value={mode} onChange={setMode} />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 14 }}>
          <Icon icon={Sun} style={{ width: 18, height: 18, color: mode === "light" ? colors.primary : colors.textMuted }} />
          <Icon icon={Moon} style={{ width: 18, height: 18, color: mode === "dark" ? colors.primary : colors.textMuted }} />
          <Icon icon={Smartphone} style={{ width: 18, height: 18, color: mode === "system" ? colors.primary : colors.textMuted }} />
        </View>
      </Card>

      <View style={{ height: 16 }} />
      <SectionTitle>{t.profile.devices}</SectionTitle>
      <Card padded={false}>
        {devices.map((device) => (
          <ListRow
            key={device.name}
            title={device.name}
            subtitle={`${device.platform} · ${device.lastUsedLabel}`}
            left={<Icon icon={Smartphone} style={{ width: 18, height: 18, color: colors.textMuted }} />}
            right={device.current ? <Badge label={t.common.online} tone="success" /> : <ChevronRight size={16} color={colors.textMuted} />}
          />
        ))}
      </Card>

      <View style={{ height: 16 }} />
      <SectionTitle>{t.profile.syncSection}</SectionTitle>
      <Card>
        <ListRow
          title={`${sync.pendingQuestions} ${t.profile.syncPending}`}
          subtitle={`${t.profile.lastSync} · ${sync.lastSyncLabel}`}
          style={{ borderBottomWidth: 0 }}
        />
        <Button label={t.common.syncNow} variant="secondary" />
      </Card>

      <View style={{ height: 16 }} />
      <SectionTitle>{t.profile.demoRole}</SectionTitle>
      <Card>
        <View style={{ gap: 8 }}>
          {DEMO_ROLES.map((option) => {
            const active = option === role;
            return (
              <Button
                key={option}
                label={t.roles[option]}
                variant={active ? "primary" : "secondary"}
                onPress={() => setRole(option)}
              />
            );
          })}
        </View>
        <Text style={{ fontSize: 11.5, color: colors.textMuted, lineHeight: 17, marginTop: 10 }}>{t.profile.demoNote}</Text>
      </Card>

      <View style={{ height: 16 }} />
      <Card>
        <Button label={t.profile.signOut} variant="ghost" />
      </Card>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 18 }}>
        <Icon icon={Globe} style={{ width: 14, height: 14, color: colors.textMuted }} />
        <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
          {t.common.appName} · {t.common.version} 1.0.0 · {Platform.OS}
        </Text>
      </View>
    </Screen>
  );
}
