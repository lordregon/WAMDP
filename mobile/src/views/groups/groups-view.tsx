import { FlatList, StyleSheet, Text, View } from "react-native";
import { Building2, Folder, Users } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { StateSwitcher } from "@/components/ui/state-switcher";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import type { MyGroup } from "@/demo/demo-groups";
import { useGroupsViewModel } from "@/view-models/groups/use-groups-view-model";

const TYPE_ICON = { team: Users, department: Building2, project: Folder } as const;

/**
 * "Mes groupes" (#131): every group the person belongs to — the teams, departments and projects that
 * decide which documents they see. Reached from the history drawer and from the Profile screen.
 */
export function GroupsView() {
  const { groups, totalMembers, state, setState } = useGroupsViewModel();
  const { t } = useI18n();
  const { colors } = useTheme();

  return (
    <Screen title={t.groups.title} subtitle={t.groups.subtitle}>
      {state === "loading" ? (
        <LoadingState />
      ) : state === "error" ? (
        <ErrorState message="Impossible de charger vos groupes." onRetry={() => setState("default")} />
      ) : groups.length === 0 ? (
        <EmptyState title={t.groups.emptyTitle} body={t.groups.emptyBody} />
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={[styles.totalIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon icon={Users} style={{ width: 22, height: 22, color: colors.primary }} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.brand, fontSize: 22, color: colors.text }}>{groups.length}</Text>
                <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                  {t.groups.title.toLowerCase()} · {totalMembers} {t.groups.memberCount}
                </Text>
              </View>
              <Badge label={t.common.demo} tone="neutral" />
            </View>
          </Card>

          <FlatList
            data={groups}
            keyExtractor={(item) => item.id}
            scrollEnabled={false}
            contentContainerStyle={{ gap: 8, marginTop: 8 }}
            renderItem={({ item }) => <GroupCard group={item} />}
          />
        </>
      )}
      <StateSwitcher value={state} onChange={setState} />
    </Screen>
  );
}

function GroupCard({ group }: { group: MyGroup }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const TypeIcon = TYPE_ICON[group.type];

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
          <Icon icon={TypeIcon} style={{ width: 20, height: 20, color: colors.primary }} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: FONTS.brand, fontSize: 15.5, color: colors.text }} numberOfLines={1}>
            {group.name}
          </Text>
          <Text style={{ fontSize: 12.5, color: colors.textMuted, marginTop: 2 }} numberOfLines={1}>
            {group.workspaceName} · {group.memberCount} {t.groups.memberCount} · {group.documentCount} {t.groups.documents}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
        <Badge label={group.role} tone="primary" />
        <Badge label={`${t.groups.since} ${group.sinceLabel}`} tone="neutral" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: { width: 42, height: 42, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
  totalIcon: { width: 46, height: 46, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
});
