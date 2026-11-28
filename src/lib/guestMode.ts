/**
 * One condition, written once. The visitor editor and its discovery strip only
 * exist when there is no session *and* the URL is not a shared-note link.
 *
 * A shared note must keep the login wall: the visitor has no access to that
 * document, and showing a local draft there would promise an editor that cannot
 * read the note. Logged-in sessions never see the strip either.
 */
export interface GuestViewContext {
  hasUser: boolean
  hasSharedNote: boolean
  /**
   * `true` while the persisted session is still being read. The visitor frame
   * must wait for the answer: `user` is null during that frame, and treating a
   * pending session as a visitor seeded the tour note (plus an empty one) into
   * the local store on every reload — which the sign-in migration then copied
   * into the account, two notes per page load.
   */
  authLoading?: boolean
}

export function shouldShowGuestView({
  hasUser,
  hasSharedNote,
  authLoading = false,
}: GuestViewContext): boolean {
  return !authLoading && !hasUser && !hasSharedNote
}

/** The two actions that move a whole vault through the server. */
export type GatedAction = 'import' | 'export'

/**
 * Import and export read and write the vault through the server, so a visitor
 * with only a local store cannot run them. The rule lives here, next to the
 * other visitor decision, so the three entry points (settings, empty pane, note
 * menu) cannot disagree about it.
 *
 * Returns the action that must be refused, or `null` when the session may go
 * ahead.
 */
export function gatedAction(hasUser: boolean, action: GatedAction): GatedAction | null {
  return hasUser ? null : action
}
