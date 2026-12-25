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
  /** Signed in with an account other than the expected one. */
  | 'wrong-account'
  /** Google did not say who signed in, so the data could not be kept apart from others. */
  | 'account-unknown'
  /** Another account was signed in, and a cleanup for it is still running. */
  | 'account-busy'
  /** Another account was signed in. It has to be signed out completely first. */
  | 'account-switched'
  | 'failed'

/** What the interface may know. The access token is deliberately not part of it. */
export type GoogleAuthState =
  | { status: 'disconnected'; problem: SignInProblem | null; wasRevoked: boolean | null }
  | { status: 'connecting' }
  | {
      status: 'connected'
      /** Google's own ID of the account. It stays the same if the email address changes. */
      accountId: string
      /** The email address, as a label only. */
      account: string | null
      connectedAt: IsoDateString
    }
  | { status: 'expired' }

export interface GoogleAccount {
  id: string
  email: string | null
}

export interface GoogleAuthOptions {
  clientId: string
  /** The only permission this sign-in asks for. Read-only metadata by default. */
  scope?: string
  /** The one account that is accepted, if it matters. Null when it is unknown. */
  getRequiredAccount?: () => GoogleAccount | null
  loadIdentity: () => Promise<GoogleOAuth>
  /** Asks Google who the token belongs to. */
  loadAccount: () => Promise<GoogleAccount | null>
  /**
   * Decides about an account before anything learns that it is connected. Returns why it is
   * not accepted, or null.
   */
  admitAccount?: (account: GoogleAccount) => Promise<SignInProblem | null>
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
  readonly #scope: string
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
    this.#scope = options.scope ?? DRIVE_SCOPE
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

      const account = await this.#options.loadAccount().catch(() => null)
      if (!isCurrent()) return false
      // Google can reject even a new token, for example after a policy change.
      if (!this.#token) throw new SignInError('failed')
      const { getRequiredAccount } = this.#options
      if (getRequiredAccount && (account === null || account.id !== getRequiredAccount()?.id)) {
        throw new SignInError('wrong-account')
      }
      if (account === null) throw new SignInError('account-unknown')
      const problem = (await this.#options.admitAccount?.(account)) ?? null
      if (!isCurrent()) return false
      if (problem) throw new SignInError(problem)
      this.#state.set({
        status: 'connected',
        accountId: account.id,
        account: account.email,
        connectedAt: new Date().toISOString(),
      })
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

  /**
   * Forgets the token without withdrawing the permission. Google can only withdraw
   * all permissions of the app together, which would end every other sign-in too.
   */
  readonly release = (): void => {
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
    const loginHint = this.#options.getRequiredAccount?.()?.email
    return new Promise((resolve, reject) => {
      oauth
        .initTokenClient({
          client_id: this.#options.clientId,
          scope: this.#scope,
          // Keeps the token from carrying permissions given on other occasions.
          include_granted_scopes: false,
          ...(loginHint && { login_hint: loginHint }),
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
    if (!scope?.split(' ').includes(this.#scope)) throw new SignInError('permission-missing')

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
