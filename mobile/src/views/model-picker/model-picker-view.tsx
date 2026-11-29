import { AndroidGrabber } from "@/components/grabber";
import { Icon } from "@/components/icon";
import { useI18n } from "@/i18n";
import { cn } from "@/utils/tailwind";
import { useModelPickerViewModel } from "@/view-models";
import type { LucideIcon } from "lucide-react-native";
import { Archive, Pencil, Sparkles, Star, Trash2 } from "lucide-react-native";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";

function ActionRow({
  icon,
  label,
  destructive,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  destructive?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-5 py-3.5 gap-3.5 active:bg-muted"
    >
      <Icon
        icon={icon}
        className={cn(
          "w-5 h-5",
          destructive ? "text-red-500" : "text-foreground",
        )}
      />
      <Text
        className={cn(
          "flex-1 text-[17px]",
          destructive ? "text-red-500" : "text-foreground",
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ModelPickerView() {
  const vm = useModelPickerViewModel();
  const { translations } = useI18n();

  return (
    <ScrollView
      className="flex-1"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="android:pb-safe"
    >
      <AndroidGrabber />
      <View className="pt-2">
        <ActionRow
          icon={Archive}
          label={translations.modelPicker.addToProject}
          onPress={vm.onAddToProject}
        />
        <ActionRow
          icon={Star}
          label={translations.modelPicker.star}
          onPress={vm.onStar}
        />
        <ActionRow
          icon={Pencil}
          label={translations.modelPicker.rename}
          onPress={vm.onRename}
        />
        <ActionRow
          icon={Trash2}
          label={translations.modelPicker.delete}
          destructive
          onPress={vm.onDelete}
        />
      </View>

      <View className="h-px bg-border mx-5 my-1" />

      <View className="flex-row items-center px-5 py-3 gap-3.5">
        <Icon icon={Sparkles} className="w-5 h-5 text-foreground" />
        <View className="flex-1">
          <Text className="text-[17px] text-foreground">
            {translations.modelPicker.extendedThinking}
          </Text>
          <Text className="text-[13px] text-muted-foreground">
            {translations.modelPicker.extendedThinkingDesc}
          </Text>
        </View>
        <Switch
          value={vm.extendedThinking}
          onValueChange={vm.setExtendedThinking}
        />
      </View>
    </ScrollView>
  );
}
