import { Icon } from "@/components/icon";
import { useI18n } from "@/i18n";
import { useCapabilitiesViewModel } from "@/view-models";
import type { LucideIcon } from "lucide-react-native";
import {
  Box,
  Brain,
  Check,
  ChevronRight,
  FileCog,
  Globe,
  Search,
} from "lucide-react-native";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";

export function CapabilitiesView() {
  const vm = useCapabilitiesViewModel();
  const { translations } = useI18n();

  return (
    <ScrollView
      className="flex-1 bg-background text-foreground"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-10"
    >
      <CapabilityToggle
        icon={Box}
        label={translations.capabilities.artifacts}
        description={translations.capabilities.artifactsDesc}
        value={vm.artifacts}
        onValueChange={vm.setArtifacts}
      />
      <CapabilityToggle
        icon={FileCog}
        label={translations.capabilities.codeExecution}
        description={translations.capabilities.codeExecutionDesc}
        value={vm.codeExecution}
        onValueChange={vm.setCodeExecution}
      />
      <CapabilityToggle
        icon={Globe}
        label={translations.capabilities.webSearch}
        description={translations.capabilities.webSearchDesc}
        value={vm.webSearch}
        onValueChange={vm.setWebSearch}
      />

      <View className="h-px bg-border mx-5 mt-2" />

      <SectionHeader title={translations.capabilities.memorySection} />

      <CapabilityToggle
        icon={Search}
        label={translations.capabilities.searchChats}
        description={translations.capabilities.searchChatsDesc}
        value={vm.searchChats}
        onValueChange={vm.setSearchChats}
      />
      <CapabilityToggle
        icon={Brain}
        label={translations.capabilities.generateMemory}
        description={translations.capabilities.generateMemoryDesc}
        value={vm.generateMemory}
        onValueChange={vm.setGenerateMemory}
      />

      {/* View your memory card */}
      <View className="mx-5 mt-4 bg-muted rounded-xl px-4 py-3.5 flex-row items-center border-continuous">
        <View className="flex-1">
          <Text className="text-[15px] font-medium text-foreground">
            {translations.capabilities.viewMemory}
          </Text>
          <Text className="text-[13px] text-muted-foreground mt-0.5">
            {translations.capabilities.viewMemoryUpdated}
          </Text>
        </View>
        <Icon icon={ChevronRight} className="w-3.5 h-3.5 text-muted-foreground" />
      </View>

      <View className="h-px bg-border mx-5 mt-6" />

      <SectionHeader title={translations.capabilities.toolAccessSection} />

      <ToolAccessOption
        label={translations.capabilities.toolAuto}
        description={translations.capabilities.toolAutoDesc}
        selected={vm.toolAccess === "auto"}
        onPress={() => vm.setToolAccess("auto")}
      />
      <ToolAccessOption
        label={translations.capabilities.toolOnDemand}
        description={translations.capabilities.toolOnDemandDesc}
        selected={vm.toolAccess === "on_demand"}
        onPress={() => vm.setToolAccess("on_demand")}
      />
      <ToolAccessOption
        label={translations.capabilities.toolAlways}
        selected={vm.toolAccess === "always"}
        onPress={() => vm.setToolAccess("always")}
      />
    </ScrollView>
  );
}

function ToolAccessOption({
  label,
  description,
  selected,
  onPress,
}: {
  label: string;
  description?: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center px-5 py-3 gap-4 active:bg-muted">
      <View className="flex-1">
        <Text className="text-[17px] text-foreground">{label}</Text>
        {description && (
          <Text className="text-[13px] text-muted-foreground">
            {description}
          </Text>
        )}
      </View>
      {selected && <Icon icon={Check} className="w-5 h-5 text-blue-500" />}
    </Pressable>
  );
}

function CapabilityToggle({
  icon,
  label,
  description,
  value,
  onValueChange,
}: {
  icon: LucideIcon;
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View className="flex-row items-center px-5 py-3.5 gap-4">
      <Icon icon={icon} className="w-5 h-5 text-foreground" />
      <View className="flex-1 gap-0.5">
        <Text className="text-[17px] text-foreground">{label}</Text>
        {description && (
          <Text className="text-[13px] text-muted-foreground leading-snug">
            {description}
          </Text>
        )}
      </View>
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <Text className="text-[15px] font-semibold text-foreground px-5 pt-6 pb-2">
      {title}
    </Text>
  );
}
