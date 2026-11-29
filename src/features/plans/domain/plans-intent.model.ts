/** What the plan manager opens on: a new-plan form, a rename form for plan `id`, the "delete this plan?" question for plan `id`, or the Homes view. Nothing = the list. */
export type PlansIntent =
  { do: 'new' } | { do: 'homes' } | { do: 'edit'; id: number } | { do: 'delete'; id: number };
