import type { DemoRole } from "@/services/permissions";

/** A group the person belongs to, as the "Mes groupes" screen shows it (#131). */
export interface MyGroup {
  id: string;
  name: string;
  /** class / department / team */
  type: "class" | "department" | "team";
  schoolName: string;
  memberCount: number;
  /** The role the person holds in that group, for the label of the card. */
  role: string;
  sinceLabel: string;
  documentCount: number;
}

const GROUPS_BY_ROLE: Record<DemoRole, MyGroup[]> = {
  student: [
    {
      id: "grp-1",
      name: "Classe 4-ISI-A",
      type: "class",
      schoolName: "Lycée Démo Orvia",
      memberCount: 32,
      role: "Étudiant",
      sinceLabel: "Septembre 2025",
      documentCount: 8,
    },
    {
      id: "grp-2",
      name: "Mathématiques — option A",
      type: "department",
      schoolName: "Lycée Démo Orvia",
      memberCount: 18,
      role: "Étudiant",
      sinceLabel: "Septembre 2025",
      documentCount: 5,
    },
    {
      id: "grp-3",
      name: "Club robotique",
      type: "team",
      schoolName: "Lycée Démo Orvia",
      memberCount: 11,
      role: "Étudiant",
      sinceLabel: "Novembre 2025",
      documentCount: 2,
    },
  ],
  guest: [
    {
      id: "grp-4",
      name: "Parents — 4-ISI-A",
      type: "team",
      schoolName: "Lycée Démo Orvia",
      memberCount: 24,
      role: "Invité",
      sinceLabel: "Octobre 2025",
      documentCount: 3,
    },
  ],
  staff: [
    {
      id: "grp-5",
      name: "Classe 4-ISI-A",
      type: "class",
      schoolName: "Lycée Démo Orvia",
      memberCount: 32,
      role: "Personnel",
      sinceLabel: "Septembre 2024",
      documentCount: 8,
    },
    {
      id: "grp-6",
      name: "Département Mathématiques",
      type: "department",
      schoolName: "Lycée Démo Orvia",
      memberCount: 9,
      role: "Personnel",
      sinceLabel: "Septembre 2024",
      documentCount: 12,
    },
  ],
  staffManager: [
    {
      id: "grp-5",
      name: "Classe 4-ISI-A",
      type: "class",
      schoolName: "Lycée Démo Orvia",
      memberCount: 32,
      role: "Personnel",
      sinceLabel: "Septembre 2024",
      documentCount: 8,
    },
    {
      id: "grp-6",
      name: "Département Mathématiques",
      type: "department",
      schoolName: "Lycée Démo Orvia",
      memberCount: 9,
      role: "Personnel",
      sinceLabel: "Septembre 2024",
      documentCount: 12,
    },
  ],
};

export function demoGroups(role: DemoRole): MyGroup[] {
  return GROUPS_BY_ROLE[role];
}
