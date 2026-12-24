import { DRIVE_SCOPE } from '@/adapters/google-drive/google-config'
import type { GoogleOAuth, TokenResponse } from '@/adapters/google-drive/google-identity'
import { DriveError } from '@/core/drive/drive-types'
import { ObservableState } from '@/core/observable-state'
import type { IsoDateString } from '@/types'

/** Tokens are given up slightly early, so none runs out during a request. */
const EXPIRY_MARGIN_MS = 60_000

export type SignInProblem =
  | 'library-unavailable'
  | 'popup-blocked'
  | 'popup-closed'
  | 'denied'
  | 'permission-missing'
  | 'failed'

/** What the interface may know. The access token is deliberately not part of it. */
export type GoogleAuthState =
  | { status: 'disconnected'; problem: SignInProblem | null; wasRevoked: boolean | null }
  | { status: 'connecting' }
  | { status: 'connected'; account: string | null; connectedAt: IsoDateString }
  | { status: 'expired' }

export interface GoogleAuthOptions {
  clientId: string
  loadIdentity: () => Promise<GoogleOAuth>
  /** Looks up the email address of the signed-in account. */
  loadAccount: () => Promise<string | null>
}

class SignInError extends Error {
  readonly problem: SignInProblem

  constructor(problem: SignInProblem) {
    super(problem)
    this.problem = problem
  }
}

/**
 * Signs in with Google's token model. The token exists only in a private field
 * of this object: it is never stored, logged or put into observable state, and
 * is gone when the page closes.
 */
export class GoogleAuth {
  readonly #options: GoogleAuthOptions
  readonly #state = new ObservableState<GoogleAuthState>({
    status: 'disconnected',
    problem: null,
    wasRevoked: null,
  })
  #token: { value: string; expiresAt: number } | null = null
  #expiryTimer: ReturnType<typeof setTimeout> | undefined
  /** Identifies the latest attempt, so an answer to an abandoned one is ignored. */
  #attempt = 0

  constructor(options: GoogleAuthOptions) {
    this.#options = options
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  /** Must follow a click, because the browser blocks other sign-in windows. */
  readonly connect = async (): Promise<boolean> => {
    const attempt = (this.#attempt += 1)
    const isCurrent = () => attempt === this.#attempt
    this.#forgetToken()
    this.#state.set({ status: 'connecting' })

    try {
      const response = await this.#requestToken()
      if (!isCurrent()) return false
      this.#acceptToken(response)

      // Only a label, so the connection works without it.
      const account = await this.#options.loadAccount().catch(() => null)
      if (!isCurrent()) return false
      // Google can reject even a new token, for example after a policy change.
      if (!this.#token) throw new SignInError('failed')
      this.#state.set({ status: 'connected', account, connectedAt: new Date().toISOString() })
      return true
    } catch (error) {
      if (!isCurrent()) return false
      this.#forgetToken()
      const problem = error instanceof SignInError ? error.problem : 'failed'
      this.#state.set({ status: 'disconnected', problem, wasRevoked: null })
      return false
    }
  }

  /** Gives up waiting for the sign-in window. */
  readonly cancelConnect = (): void => {
    if (this.#state.get().status !== 'connecting') return
    this.#attempt += 1
    this.#forgetToken()
    this.#state.set({ status: 'disconnected', problem: null, wasRevoked: null })
  }

  /** Forgets the token and asks Google to withdraw the permission. */
  readonly disconnect = async (): Promise<void> => {
    const attempt = (this.#attempt += 1)
    const token = this.#token?.value
    this.#forgetToken()
    this.#state.set({ status: 'disconnected', problem: null, wasRevoked: null })

    const wasRevoked = token ? await this.#revoke(token) : false
    if (attempt === this.#attempt) {
      this.#state.set({ status: 'disconnected', problem: null, wasRevoked })
    }
  }

  hasValidToken(): boolean {
    return this.#token !== null && this.#token.expiresAt > Date.now()
  }

  /** For the API client only. Throws when the user has to sign in again. */
  getAccessToken(): string {
    if (!this.#token || !this.hasValidToken()) {
      this.#expire()
      throw new DriveError('sign-in-expired')
    }
    return this.#token.value
  }

  /** Called when Google rejects a token, for example after access was withdrawn. */
  rejectToken(token: string): void {
    if (this.#token?.value === token) this.#expire()
  }

  async #requestToken(): Promise<TokenResponse> {
    const oauth = await this.#options.loadIdentity().catch(() => {
      throw new SignInError('library-unavailable')
    })
    return new Promise((resolve, reject) => {
      oauth
        .initTokenClient({
          client_id: this.#options.clientId,
          scope: DRIVE_SCOPE,
          // Keeps the token from carrying permissions given on other occasions.
          include_granted_scopes: false,
          callback: resolve,
          error_callback: ({ type }) =>
            reject(
              new SignInError(
                type === 'popup_failed_to_open'
                  ? 'popup-blocked'
                  : type === 'popup_closed'
                    ? 'popup-closed'
                    : 'failed',
              ),
            ),
        })
        .requestAccessToken()
    })
  }

  #acceptToken({ access_token, expires_in, scope, error }: TokenResponse): void {
    if (error) throw new SignInError(error === 'access_denied' ? 'denied' : 'failed')
    const lifetimeMs = Number(expires_in) * 1000
    if (!access_token || !Number.isFinite(lifetimeMs)) throw new SignInError('failed')
    // Users can sign in but leave the permission itself unticked.
    if (!scope?.split(' ').includes(DRIVE_SCOPE)) throw new SignInError('permission-missing')

    const usableMs = Math.max(0, lifetimeMs - EXPIRY_MARGIN_MS)
    this.#token = { value: access_token, expiresAt: Date.now() + usableMs }
    this.#expiryTimer = setTimeout(() => this.#expire(), usableMs)
  }

  async #revoke(token: string): Promise<boolean> {
    try {
      const oauth = await this.#options.loadIdentity()
      return await new Promise((resolve) => {
        oauth.revoke(token, ({ successful }) => resolve(successful === true))
      })
    } catch {
      return false
    }
  }

  #expire(): void {
    const { status } = this.#state.get()
    this.#forgetToken()
    if (status === 'connected') this.#state.set({ status: 'expired' })
  }

  #forgetToken(): void {
    this.#token = null
    clearTimeout(this.#expiryTimer)
  }
}
