const SCRIPT_URL = 'https://accounts.google.com/gsi/client'

export interface TokenResponse {
  access_token?: string
  /** Lifetime in seconds. */
  expires_in?: number | string
  scope?: string
  error?: string
}

export interface TokenClientConfig {
  client_id: string
  scope: string
  include_granted_scopes: boolean
  /** Account to preselect. */
  login_hint?: string
  callback: (response: TokenResponse) => void
  /** Problems outside OAuth, such as a blocked or closed window. */
  error_callback: (error: { type?: string }) => void
}

/** The parts of Google Identity Services that CipherSpan uses. */
export interface GoogleOAuth {
  initTokenClient: (config: TokenClientConfig) => { requestAccessToken: () => void }
  revoke: (accessToken: string, done: (result: { successful?: boolean }) => void) => void
}

let loading: Promise<GoogleOAuth> | null = null

/**
 * Loads Google's sign-in library. It has to come from Google's own server, so
 * it is loaded only when the user opens the Google Drive page.
 */
export function loadGoogleIdentity(): Promise<GoogleOAuth> {
  loading ??= new Promise<GoogleOAuth>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      script.remove()
      // Lets the next attempt load it again.
      loading = null
      reject(new Error('Google sign-in could not be loaded'))
    }
    script.src = SCRIPT_URL
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.onerror = fail
    script.onload = () => {
      const { google } = window as { google?: { accounts?: { oauth2?: GoogleOAuth } } }
      if (google?.accounts?.oauth2) resolve(google.accounts.oauth2)
      else fail()
    }
    document.head.append(script)
  })
  return loading
}
