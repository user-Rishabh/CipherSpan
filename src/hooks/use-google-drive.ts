import { useEffect, useSyncExternalStore } from 'react'

import { DriveClient } from '@/adapters/google-drive/drive-client'
import { createDriveSource, loadAccount } from '@/adapters/google-drive/drive-source'
import { createDriveTrash } from '@/adapters/google-drive/drive-trash'
import { GoogleAuth, type GoogleAccount } from '@/adapters/google-drive/google-auth'
import { DRIVE_CLEANUP_SCOPE, googleConfig } from '@/adapters/google-drive/google-config'
import { loadGoogleIdentity } from '@/adapters/google-drive/google-identity'
import { DriveScanManager } from '@/core/drive/drive-scan-manager'
import { admitAccount } from '@/hooks/account'
import { followOwner } from '@/lib/owner'

const auth: GoogleAuth = new GoogleAuth({
  // Never used without a client ID, because the page then offers no way to connect.
  clientId: googleConfig.status === 'ready' ? googleConfig.clientId : '',
  loadIdentity: loadGoogleIdentity,
  loadAccount: () => loadAccount(client),
  admitAccount,
})
const client = new DriveClient(auth)
export const driveScanner = new DriveScanManager(createDriveSource(client))

let lastAccount: GoogleAccount | null = null

/** The account whose files are listed, even if its sign-in has expired since. */
export function getScannedAccount(): GoogleAccount | null {
  return lastAccount
}

/**
 * A second sign-in with its own token, for the cleanup only. Scans keep using the
 * read-only one, so they can never use or request the wider permission.
 */
export const cleanupAuth: GoogleAuth = new GoogleAuth({
  clientId: googleConfig.status === 'ready' ? googleConfig.clientId : '',
  scope: DRIVE_CLEANUP_SCOPE,
  loadIdentity: loadGoogleIdentity,
  loadAccount: () => loadAccount(cleanupClient),
  getRequiredAccount: getScannedAccount,
})
const cleanupClient = new DriveClient(cleanupAuth)
export const driveTrash = createDriveTrash(cleanupClient, cleanupAuth)

async function connect(): Promise<boolean> {
  const isConnected = await auth.connect()
  const state = auth.getState()
  if (isConnected && state.status === 'connected') {
    // Never show one account's files under the name of another.
    if (state.accountId !== lastAccount?.id) {
      driveScanner.clear()
      cleanupAuth.release()
    }
    lastAccount = { id: state.accountId, email: state.account }
  }
  return isConnected
}

/** Signs in first if the token has run out, using the same click. */
export async function startDriveScan(): Promise<void> {
  if (auth.hasValidToken() || (await connect())) await driveScanner.start()
}

const actions = {
  connect: () => void connect(),
  cancelConnect: auth.cancelConnect,
  disconnect: () => {
    driveScanner.clear()
    lastAccount = null
    // Google withdraws all permissions of the app together, so one valid token is enough.
    if (!auth.hasValidToken() && cleanupAuth.hasValidToken()) void cleanupAuth.disconnect()
    else cleanupAuth.release()
    void auth.disconnect()
  },
  cancelScan: driveScanner.cancel,
}

/** Ends the sign-in on this page. Google keeps the permission until it is disconnected. */
function signOutOfGoogle(): void {
  driveScanner.clear()
  lastAccount = null
  cleanupAuth.release()
  auth.release()
}

followOwner((ownerId) => {
  if (ownerId === null) signOutOfGoogle()
})

export function useGoogleAuthState() {
  return useSyncExternalStore(auth.subscribe, auth.getState)
}

export function useGoogleDrive() {
  // Loaded in advance, so that the sign-in window can open directly on a click.
  useEffect(() => {
    if (googleConfig.status === 'ready') loadGoogleIdentity().catch(() => undefined)
  }, [])

  return {
    configStatus: googleConfig.status,
    auth: useGoogleAuthState(),
    scan: useSyncExternalStore(driveScanner.subscribe, driveScanner.getState),
    ...actions,
  }
}

export function getAccountLabel(account: GoogleAccount | null): string {
  return account?.email ?? 'your Google account'
}
