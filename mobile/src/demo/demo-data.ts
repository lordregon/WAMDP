import type { Chat, DeviceSummary, DocumentItem, SavedAnswer, Space, SyncSummary, UserSummary } from "@/models";
import type { DemoRole } from "@/services/permissions";

/**
 * Demonstration data for the screens (#131). Every value looks like what the API will return, so the
 * layouts are reviewed with realistic content; nothing here is fetched and nothing is saved.
 *
 * The assistant answers from **any document that was imported**, on any topic — not only course notes —
 * so the demo content is deliberately generic: contracts, policies, specifications, meeting notes.
 */
export const DEMO_WORKSPACE = "Espace démo Orvia";

export const DEMO_SPACES: Space[] = [
  { id: "space-legal", name: "Contrats", description: "Contrats signés, avenants et renouvellements", documentCount: 2, icon: "contract" },
  {
    id: "space-people",
    name: "Ressources humaines",
    description: "Politiques internes et procédures",
    documentCount: 2,
    icon: "people",
  },
  { id: "space-projects", name: "Projets", description: "Spécifications, comptes rendus et manuels", documentCount: 4, icon: "project" },
];

export const DEMO_DOCUMENTS: DocumentItem[] = [
  {
    id: "doc-1",
    spaceId: "space-legal",
    title: "Contrat de prestation 2026",
    kind: "pdf",
    sizeLabel: "1,8 Mo",
    updatedLabel: "Hier",
    status: "ready",
    offline: true,
    audience: "Département Juridique",
  },
  {
    id: "doc-2",
    spaceId: "space-legal",
    title: "Avenant n°2 — Maintenance",
    kind: "pdf",
    sizeLabel: "640 Ko",
    updatedLabel: "il y a 3 jours",
    status: "ready",
    offline: false,
    audience: "Département Juridique",
  },
  {
    id: "doc-3",
    spaceId: "space-people",
    title: "Politique de congés 2026",
    kind: "pdf",
    sizeLabel: "420 Ko",
    updatedLabel: "il y a 5 jours",
    status: "ready",
    offline: true,
    audience: "Tout l'espace",
  },
  {
    id: "doc-4",
    spaceId: "space-people",
    title: "Procédure d'onboarding",
    kind: "slides",
    sizeLabel: "2,1 Mo",
    updatedLabel: "il y a 1 semaine",
    status: "processing",
    offline: false,
    audience: "Tout l'espace",
  },
  {
    id: "doc-5",
    spaceId: "space-projects",
    title: "Spécifications — Projet Atlas",
    kind: "pdf",
    sizeLabel: "3,4 Mo",
    updatedLabel: "il y a 2 semaines",
    status: "ready",
    offline: false,
    audience: "Projet Atlas",
  },
  {
    id: "doc-6",
    spaceId: "space-projects",
    title: "Compte rendu — Réunion du 12 mai",
    kind: "pdf",
    sizeLabel: "180 Ko",
    updatedLabel: "il y a 3 semaines",
    status: "ready",
    offline: true,
    audience: "Projet Atlas",
  },
  {
    id: "doc-7",
    spaceId: "space-projects",
    title: "Manuel utilisateur — Console",
    kind: "pdf",
    sizeLabel: "5,2 Mo",
    updatedLabel: "il y a 1 mois",
    status: "ready",
    offline: false,
    audience: "Tout l'espace",
  },
  {
    id: "doc-8",
    spaceId: "space-projects",
    title: "Rapport annuel 2025",
    kind: "pdf",
    sizeLabel: "900 Ko",
    updatedLabel: "il y a 1 mois",
    status: "failed",
    offline: false,
    audience: "Direction",
  },
];

export const DEMO_CHATS: Chat[] = [
  {
    id: "chat-1",
    title: "Préavis de résiliation",
    preview: "Le contrat prévoit un préavis de trois mois, notifié par écrit…",
    whenLabel: "Aujourd'hui",
    unread: false,
    messages: [
      {
        id: "m1",
        from: "user",
        text: "Quel est le préavis pour résilier le contrat de prestation ?",
        at: "09:12",
      },
      {
        id: "m2",
        from: "assistant",
        text: "Le contrat de prestation 2026 prévoit un **préavis de trois mois**, notifié par écrit (courrier ou e-mail avec accusé de réception).\n\nL'avenant n°2 ajoute une exception : en cas de manquement grave, la résiliation prend effet immédiatement, après mise en demeure restée sans réponse pendant quinze jours.",
        sources: ["Contrat de prestation 2026", "Avenant n°2 — Maintenance"],
        at: "09:12",
      },
    ],
  },
  {
    id: "chat-2",
    title: "Report des congés",
    preview: "Le solde peut être reporté jusqu'au 31 mars de l'année suivante…",
    whenLabel: "Hier",
    unread: true,
    messages: [
      {
        id: "m3",
        from: "user",
        text: "Comment fonctionne le report des congés payés ?",
        at: "18:40",
      },
      {
        id: "m4",
        from: "assistant",
        text: "Les jours non pris peuvent être **reportés jusqu'au 31 mars** de l'année suivante.\n\nAu-delà, ils sont perdus, sauf absence liée à un congé maternité ou à un arrêt de travail : dans ces cas, le report court jusqu'à six mois après la reprise.",
        sources: ["Politique de congés 2026"],
        at: "18:41",
      },
    ],
  },
  {
    id: "chat-3",
    title: "Périmètre du projet Atlas",
    preview: "Le périmètre couvre l'import, la recherche et les rôles…",
    whenLabel: "il y a 3 jours",
    unread: false,
    messages: [
      { id: "m5", from: "user", text: "Quel est le périmètre du projet Atlas ?", at: "07:30" },
      {
        id: "m6",
        from: "assistant",
        text: "Le périmètre de la première version couvre trois blocs : l'import des documents, la recherche dans leur contenu et la gestion des rôles.\n\nLa réunion du 12 mai a ajouté un point : la synchronisation hors ligne est repoussée à la version suivante.",
        sources: ["Spécifications — Projet Atlas", "Compte rendu — Réunion du 12 mai"],
        at: "07:30",
      },
    ],
  },
];

export const DEMO_SAVED: SavedAnswer[] = [
  {
    id: "saved-1",
    question: "Quel est le préavis pour résilier le contrat de prestation ?",
    answer: "Trois mois, notifiés par écrit ; résiliation immédiate en cas de manquement grave.",
    savedLabel: "Hier",
    chatTitle: "Préavis de résiliation",
  },
  {
    id: "saved-2",
    question: "Comment fonctionne le report des congés payés ?",
    answer: "Report possible jusqu'au 31 mars de l'année suivante.",
    savedLabel: "il y a 2 jours",
    chatTitle: "Report des congés",
  },
];

const USERS: Record<DemoRole, UserSummary> = {
  member: {
    fullName: "Yasmine Haddad",
    email: "yasmine@demo-orvia.test",
    roleLabelKey: "member",
    workspaceName: DEMO_WORKSPACE,
    groupName: "Équipe Produit",
  },
  guest: {
    fullName: "Karim Belkacem",
    email: "karim@example.com",
    roleLabelKey: "guest",
    workspaceName: DEMO_WORKSPACE,
    groupName: "Invité",
  },
  contributor: {
    fullName: "Sara Benali",
    email: "sara@demo-orvia.test",
    roleLabelKey: "contributor",
    workspaceName: DEMO_WORKSPACE,
    groupName: "Département Juridique",
  },
  manager: {
    fullName: "Nora Amrani",
    email: "nora@demo-orvia.test",
    roleLabelKey: "manager",
    workspaceName: DEMO_WORKSPACE,
    groupName: "Gestion des documents",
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
