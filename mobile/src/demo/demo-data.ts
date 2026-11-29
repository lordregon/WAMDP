import type { Chat, DeviceSummary, DocumentItem, SavedAnswer, Space, SyncSummary, UserSummary } from "@/models";
import type { DemoRole } from "@/services/permissions";

/**
 * Demonstration data for the screens (#131). Every value looks like what the API will return, so the
 * layouts are reviewed with realistic content; nothing here is fetched and nothing is saved.
 */
export const DEMO_SCHOOL = "Lycée Démo Orvia";

export const DEMO_SPACES: Space[] = [
  { id: "space-cours", name: "Cours", description: "Supports de classe et chapitres", documentCount: 4, icon: "book" },
  {
    id: "space-admin",
    name: "Administratif",
    description: "Règlement, calendrier, formulaires",
    documentCount: 2,
    icon: "megaphone",
  },
  { id: "space-ressources", name: "Ressources", description: "Annales et lectures", documentCount: 2, icon: "folder" },
];

export const DEMO_DOCUMENTS: DocumentItem[] = [
  {
    id: "doc-1",
    spaceId: "space-cours",
    title: "Chapitre 4 — Les nombres complexes",
    kind: "pdf",
    sizeLabel: "2,4 Mo",
    updatedLabel: "Hier",
    status: "ready",
    offline: true,
    audience: "Classe 4-ISI-A",
  },
  {
    id: "doc-2",
    spaceId: "space-cours",
    title: "TD 3 — Suites et récurrence",
    kind: "pdf",
    sizeLabel: "1,1 Mo",
    updatedLabel: "il y a 3 jours",
    status: "ready",
    offline: false,
    audience: "Classe 4-ISI-A",
  },
  {
    id: "doc-3",
    spaceId: "space-cours",
    title: "Schéma — Fonction exponentielle",
    kind: "image",
    sizeLabel: "820 Ko",
    updatedLabel: "il y a 5 jours",
    status: "ready",
    offline: true,
    audience: "Classe 4-ISI-A",
  },
  {
    id: "doc-4",
    spaceId: "space-cours",
    title: "Corrigé du devoir surveillé 2",
    kind: "pdf",
    sizeLabel: "3,0 Mo",
    updatedLabel: "il y a 1 semaine",
    status: "processing",
    offline: false,
    audience: "Classe 4-ISI-A",
  },
  {
    id: "doc-5",
    spaceId: "space-admin",
    title: "Règlement intérieur 2026",
    kind: "pdf",
    sizeLabel: "640 Ko",
    updatedLabel: "il y a 2 semaines",
    status: "ready",
    offline: false,
    audience: "Tout l'établissement",
  },
  {
    id: "doc-6",
    spaceId: "space-admin",
    title: "Calendrier des examens",
    kind: "slides",
    sizeLabel: "1,8 Mo",
    updatedLabel: "il y a 3 semaines",
    status: "failed",
    offline: false,
    audience: "Tout l'établissement",
  },
  {
    id: "doc-7",
    spaceId: "space-ressources",
    title: "Annales 2025 — Mathématiques",
    kind: "pdf",
    sizeLabel: "5,2 Mo",
    updatedLabel: "il y a 1 mois",
    status: "ready",
    offline: false,
    audience: "Classe 4-ISI-A",
  },
  {
    id: "doc-8",
    spaceId: "space-ressources",
    title: "Lecture — La poésie engagée",
    kind: "pdf",
    sizeLabel: "900 Ko",
    updatedLabel: "il y a 1 mois",
    status: "ready",
    offline: false,
    audience: "Classe 4-ISI-A",
  },
];

export const DEMO_CHATS: Chat[] = [
  {
    id: "chat-1",
    title: "Les nombres complexes",
    preview: "Le module d'un nombre complexe se lit comme une distance…",
    whenLabel: "Aujourd'hui",
    unread: false,
    messages: [
      {
        id: "m1",
        from: "user",
        text: "Peux-tu m'expliquer ce qu'est le module d'un nombre complexe ?",
        at: "09:12",
      },
      {
        id: "m2",
        from: "assistant",
        text: "Le **module** d'un nombre complexe z = a + bi est la distance entre l'origine et le point (a, b) du plan :\n\n|z| = √(a² + b²)\n\nC'est l'équivalent de la longueur d'un vecteur. Dans le chapitre 4 de ton cours, il est utilisé pour exprimer la forme trigonométrique.",
        sources: ["Chapitre 4 — Les nombres complexes"],
        at: "09:12",
      },
    ],
  },
  {
    id: "chat-2",
    title: "Suites et récurrence",
    preview: "Pour l'hérédité, on suppose la propriété vraie au rang n…",
    whenLabel: "Hier",
    unread: true,
    messages: [
      {
        id: "m3",
        from: "user",
        text: "Comment rédiger une récurrence correctement ?",
        at: "18:40",
      },
      {
        id: "m4",
        from: "assistant",
        text: "En trois temps :\n\n1. **Initialisation** : vérifier la propriété au premier rang.\n2. **Hérédité** : supposer la propriété vraie au rang n, puis montrer qu'elle l'est au rang n + 1.\n3. **Conclusion** : la propriété est vraie pour tout n.\n\nLe TD 3 propose deux exercices guidés.",
        sources: ["TD 3 — Suites et récurrence"],
        at: "18:41",
      },
    ],
  },
  {
    id: "chat-3",
    title: "Devoirs de la semaine",
    preview: "Le DS 2 est corrigé, tu peux le relire…",
    whenLabel: "il y a 3 jours",
    unread: false,
    messages: [
      { id: "m5", from: "user", text: "Qu'est-ce que je dois rendre lundi ?", at: "07:30" },
      {
        id: "m6",
        from: "assistant",
        text: "Pour lundi, tu as l'exercice 5 du TD 3 à rendre. Le corrigé du DS 2 est disponible si tu veux vérifier tes réponses avant.",
        sources: ["TD 3 — Suites et récurrence", "Corrigé du devoir surveillé 2"],
        at: "07:30",
      },
    ],
  },
];

export const DEMO_SAVED: SavedAnswer[] = [
  {
    id: "saved-1",
    question: "Comment rédiger une récurrence correctement ?",
    answer: "En trois temps : initialisation, hérédité, conclusion.",
    savedLabel: "Hier",
    chatTitle: "Suites et récurrence",
  },
  {
    id: "saved-2",
    question: "Qu'est-ce que le module d'un nombre complexe ?",
    answer: "|z| = √(a² + b²), la distance à l'origine.",
    savedLabel: "il y a 2 jours",
    chatTitle: "Les nombres complexes",
  },
];

const USERS: Record<DemoRole, UserSummary> = {
  student: {
    fullName: "Yasmine Haddad",
    email: "yasmine@demo-a.edu",
    roleLabelKey: "student",
    schoolName: DEMO_SCHOOL,
    groupName: "Classe 4-ISI-A",
  },
  guest: {
    fullName: "Karim Belkacem",
    email: "karim@example.com",
    roleLabelKey: "guest",
    schoolName: DEMO_SCHOOL,
    groupName: "Invité",
  },
  staff: {
    fullName: "Sara Benali",
    email: "sara@demo-a.edu",
    roleLabelKey: "staff",
    schoolName: DEMO_SCHOOL,
    groupName: "Personnel",
  },
  staffManager: {
    fullName: "Nora Amrani",
    email: "nora@demo-a.edu",
    roleLabelKey: "staffManager",
    schoolName: DEMO_SCHOOL,
    groupName: "Personnel — documents",
  },
};

export function demoUser(role: DemoRole): UserSummary {
  return USERS[role];
}

export const DEMO_DEVICES: DeviceSummary[] = [
  { name: "Pixel 8", platform: "Android 15", lastUsedLabel: "Maintenant", current: true },
  { name: "iPad Air", platform: "iPadOS 18", lastUsedLabel: "Hier", current: false },
];

export function demoSync(role: DemoRole): SyncSummary {
  return {
    pendingQuestions: role === "guest" ? 0 : 2,
    offlineDocuments: role === "guest" ? 0 : 3,
    lastSyncLabel: "il y a 12 min",
  };
}
