import type { DemoRole } from "@/services/permissions";

/** A group the person belongs to, as the "Mes groupes" screen shows it (#131). */
export interface MyGroup {
  id: string;
  name: string;
  /** team / department / project */
  type: "team" | "department" | "project";
  workspaceName: string;
  memberCount: number;
  /** The role the person holds in that group, for the label of the card. */
  role: string;
  sinceLabel: string;
  documentCount: number;
}

const GROUPS_BY_ROLE: Record<DemoRole, MyGroup[]> = {
  member: [
    {
      id: "grp-1",
      name: "Équipe Produit",
      type: "team",
      workspaceName: "Espace démo Orvia",
      memberCount: 12,
      role: "Membre",
      sinceLabel: "Septembre 2025",
      documentCount: 6,
    },
    {
      id: "grp-2",
      name: "Département Juridique",
      type: "department",
      workspaceName: "Espace démo Orvia",
      memberCount: 5,
      role: "Membre",
      sinceLabel: "Septembre 2025",
      documentCount: 9,
    },
    {
      id: "grp-3",
      name: "Projet Atlas",
      type: "project",
      workspaceName: "Espace démo Orvia",
      memberCount: 8,
      role: "Membre",
      sinceLabel: "Novembre 2025",
      documentCount: 4,
    },
  ],
  guest: [
    {
      id: "grp-4",
      name: "Projet Atlas",
      type: "project",
      workspaceName: "Espace démo Orvia",
      memberCount: 8,
      role: "Invité",
      sinceLabel: "Octobre 2025",
      documentCount: 4,
    },
  ],
  contributor: [
    {
      id: "grp-2",
      name: "Département Juridique",
      type: "department",
      workspaceName: "Espace démo Orvia",
      memberCount: 5,
      role: "Contributeur",
      sinceLabel: "Septembre 2024",
      documentCount: 9,
    },
    {
      id: "grp-3",
      name: "Projet Atlas",
      type: "project",
      workspaceName: "Espace démo Orvia",
      memberCount: 8,
      role: "Contributeur",
      sinceLabel: "Septembre 2024",
      documentCount: 4,
    },
  ],
  manager: [
    {
      id: "grp-2",
      name: "Département Juridique",
      type: "department",
      workspaceName: "Espace démo Orvia",
      memberCount: 5,
      role: "Gestionnaire",
      sinceLabel: "Septembre 2024",
      documentCount: 9,
    },
    {
      id: "grp-3",
      name: "Projet Atlas",
      type: "project",
      workspaceName: "Espace démo Orvia",
      memberCount: 8,
      role: "Gestionnaire",
      sinceLabel: "Septembre 2024",
      documentCount: 4,
    },
  ],
};

export function demoGroups(role: DemoRole): MyGroup[] {
  return GROUPS_BY_ROLE[role];
}
