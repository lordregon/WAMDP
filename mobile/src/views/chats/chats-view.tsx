import { Icon } from "@/components/icon";
import { Image } from "@/components/tw";
import { useI18n } from "@/i18n";
import type { ChatFilter, ChatSummary } from "@/models/chat";
import { useChatsViewModel, useDrawer } from "@/view-models";
import { Color, Link, Stack, useRouter } from "expo-router";
import { ChevronRight, Menu, Search } from "lucide-react-native";
import { useCallback } from "react";
import { Alert, FlatList, Platform, Pressable, Text, View } from "react-native";

function ChatRow({
  item,
  timeAgoLabel,
  starLabel,
  unstarLabel,
  renameLabel,
  deleteLabel,
  onRename,
  onDelete,
  onStar,
}: {
  item: ChatSummary;
  timeAgoLabel: string;
  starLabel: string;
  unstarLabel: string;
  renameLabel: string;
  deleteLabel: string;
  onRename: () => void;
  onDelete: () => void;
  onStar: () => void;
}) {
  return (
    <Link href="/" asChild>
      <Link.Trigger>
        <Pressable className="flex-row items-center px-5 py-4 active:bg-card">
          <View className="flex-1 gap-0.5 mr-3">
            <Text
              numberOfLines={1}
              className="text-[17px] text-foreground"
              selectable
            >
              {item.title}
            </Text>
            <Text className="text-[13px] text-muted-foreground">
              {timeAgoLabel}
            </Text>
          </View>
          {process.env.EXPO_OS === "ios" ? (
            <Image
              source="sf:chevron.right"
              className="w-2.5 h-4 font-medium text-muted-foreground"
            />
          ) : (
            <Icon
              icon={ChevronRight}
              className="w-2.5 h-4 text-muted-foreground"
            />
          )}
        </Pressable>
      </Link.Trigger>

      <Link.Menu>
        <Link.MenuAction
          title={item.starred ? unstarLabel : starLabel}
          icon={item.starred ? "star.fill" : "star"}
          onPress={onStar}
        />
        <Link.MenuAction title={renameLabel} icon="pencil" onPress={onRename} />
        <Link.MenuAction
          title={deleteLabel}
          icon="trash"
          destructive
          onPress={onDelete}
        />
      </Link.Menu>
    </Link>
  );
}

function EmptySearch({ text }: { text: string }) {
  return (
    <View className="flex-1 items-center justify-center pt-28 gap-3">
      <Icon icon={Search} className="w-10 h-10 text-muted-foreground" />
      <Text className="text-[17px] text-muted-foreground text-center px-10">
        {text}
      </Text>
    </View>
  );
}

export function ChatsView() {
  const vm = useChatsViewModel();
  const { renameChat, deleteChat, toggleStar } = vm;
  const { translations, format } = useI18n();

  const formatTimeAgo = useCallback(
    (daysAgo: number) => {
      if (daysAgo < 7) {
        return format(
          daysAgo === 1 ? translations.chats.dayAgo : translations.chats.daysAgo,
          { count: daysAgo },
        );
      }
      const weeks = Math.round(daysAgo / 7);
      return format(
        weeks === 1 ? translations.chats.weekAgo : translations.chats.weeksAgo,
        { count: weeks },
      );
    },
    [format, translations.chats],
  );

  const handleRename = useCallback(
    (chat: ChatSummary) => {
      if (typeof Alert.prompt !== "function") return;
      Alert.prompt(
        translations.chats.renameTitle,
        undefined,
        [
          { text: translations.chats.cancel, style: "cancel" },
          {
            text: translations.chats.ok,
            onPress: (newTitle?: string) => {
              if (newTitle?.trim()) {
                renameChat(chat.id, newTitle);
              }
            },
          },
        ],
        "plain-text",
        chat.title,
      );
    },
    [renameChat, translations.chats],
  );

  const handleDelete = useCallback(
    (chat: ChatSummary) => {
      Alert.alert(
        translations.chats.deleteTitle,
        format(translations.chats.deleteConfirm, { title: chat.title }),
        [
          { text: translations.chats.cancel, style: "cancel" },
          {
            text: translations.nav.delete,
            style: "destructive",
            onPress: () => deleteChat(chat.id),
          },
        ],
      );
    },
    [deleteChat, format, translations.chats, translations.nav.delete],
  );

  return (
    <>
      <FlatList
        data={vm.chats}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustContentInsets
        automaticallyAdjustsScrollIndicatorInsets
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="android:pb-safe pb-0"
        renderItem={({ item }) => (
          <ChatRow
            item={item}
            timeAgoLabel={formatTimeAgo(item.daysAgo)}
            starLabel={translations.chats.star}
            unstarLabel={translations.chats.unstar}
            renameLabel={translations.nav.rename}
            deleteLabel={translations.nav.delete}
            onRename={() => handleRename(item)}
            onDelete={() => handleDelete(item)}
            onStar={() => toggleStar(item.id)}
          />
        )}
        ListEmptyComponent={
          vm.search ? (
            <EmptySearch
              text={format(translations.chats.emptySearch, { query: vm.search })}
            />
          ) : undefined
        }
      />

      <Stack.SearchBar
        placeholder={translations.chats.searchPlaceholder}
        hideWhenScrolling={false}
        onChangeText={(e) => vm.setSearch(e.nativeEvent.text)}
        onCancelButtonPress={() => vm.setSearch("")}
      />

      <LeftToolbar />
      <RightToolbar filter={vm.filter} setFilter={vm.setFilter} />
      <BottomToolbar />
    </>
  );
}

function LeftToolbar() {
  const { openDrawer } = useDrawer();
  const { translations } = useI18n();

  if (process.env.EXPO_OS === "android") {
    return (
      <Stack.Toolbar placement="left" asChild>
        <Pressable
          onPress={openDrawer}
          accessibilityLabel={translations.nav.openDrawerLabel}
          accessibilityRole="button"
          className="p-2 -ml-1 active:opacity-60"
        >
          <Icon icon={Menu} className="w-6 h-6 text-foreground" />
        </Pressable>
      </Stack.Toolbar>
    );
  }
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button icon="list.bullet" onPress={openDrawer} />
    </Stack.Toolbar>
  );
}

function RightToolbar({
  filter,
  setFilter,
}: {
  filter: ChatFilter;
  setFilter: (filter: ChatFilter) => void;
}) {
  const { translations } = useI18n();

  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="line.horizontal.3.decrease">
        <Stack.Toolbar.Menu inline>
          <Stack.Toolbar.MenuAction
            icon="bubble.left.and.bubble.right"
            isOn={filter === "all"}
            onPress={() => setFilter("all")}
          >
            {translations.chats.allChats}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="star"
            isOn={filter === "starred"}
            onPress={() => setFilter("starred")}
          >
            {translations.chats.starred}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}

function BottomToolbar() {
  const router = useRouter();

  return (
    <Stack.Toolbar placement="bottom">
      {Platform.OS === "ios" && (
        <Stack.Toolbar.SearchBarSlot separateBackground />
      )}
      <Stack.Toolbar.Button
        tintColor={Color.ios.label}
        icon="square.and.pencil"
        onPress={() => router.navigate("/")}
        separateBackground
      />
    </Stack.Toolbar>
  );
}
