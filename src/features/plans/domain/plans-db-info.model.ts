/** What the plans add to the Data panel numbers. */
export type PlansDbInfo = {
  /** the home plan's working plan (see `dashboards` for every plan) */
  plan: { rev: number; updatedAt: number; bytes: number } | null;
  /** saved versions held now across all plans, and the most that are kept of each kind per plan */
  versions: number;
  keepVersions: number;
  snapshotEveryMs: number;
  /** per plan: its working plan's size and how many versions it holds */
  dashboards: { id: number; name: string; bytes: number; versions: number }[];
};
