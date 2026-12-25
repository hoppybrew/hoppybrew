/**
 * Route guard: require a session for every page except public ones.
 * Client-only (the app is SPA, ssr: false).
 *
 * The session is an `HttpOnly` cookie (#614) that no script can see, so
 * "signed in" is whatever `/auth/me` said. It is asked once per page load
 * (`useCurrentUser().ensureSession`), not once per navigation.
 */
import { authGuardTarget } from '~/composables/returnPath'
import type { SessionState } from '~/composables/useCurrentUser'

/**
 * How long a page waits for that answer. On a weak connection it may never
 * come, and the app would stay blank while everything it needs to open is on
 * the phone. After this it counts as no answer, like without a connection.
 */
export const SESSION_WAIT_MS = 4000

const within = <T>(ms: number, answer: Promise<T>, otherwise: T): Promise<T> =>
  Promise.race([answer, new Promise<T>((resolve) => setTimeout(resolve, ms, otherwise))])

export const inTime = (session: Promise<SessionState>): Promise<SessionState> =>
  within(SESSION_WAIT_MS, session, 'unknown')

/** No answer, or a server from before the welcome page: not a new install. */
const isNewInstall = () => useSetup().getState().then((state) => state.open === true, () => false)

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const session = await inTime(useCurrentUser().ensureSession())
  const signedIn = session === 'unknown' ? null : session === 'signed-in'
  const target = authGuardTarget(to, signedIn)
  // Signed out and on the way to the sign-in form. A new install has nobody
  // who could sign in: its first visitor chooses a name and a password.
  if (signedIn === false && (!target || target.path.startsWith('/login'))) {
    const isNew = await within(SESSION_WAIT_MS, isNewInstall(), false)
    if (isNew !== (to.path === '/welcome')) return navigateTo(isNew ? '/welcome' : '/login')
    if (isNew) return
  }
  if (target) return navigateTo(target.path, target.replace ? { replace: true } : undefined)
})
