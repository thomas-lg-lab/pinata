/**
 * Saves, and returns the state as it was when the save started: an edit typed while the request is in flight stays
 * unsaved, instead of being taken for saved once the request returns.
 */
export async function saveFrom(state: string, save: () => Promise<unknown>): Promise<string> {
  await save()
  return state
}
