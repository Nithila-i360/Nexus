import 'server-only';
import { Entry } from '@napi-rs/keyring';

const SERVICE = 'nexus';
const ACCOUNT = 'mongodb-uri';

/** Persists the last-used MongoDB URI in the OS's native credential store
 *  (macOS Keychain / Windows Credential Manager / Linux Secret Service) via
 *  `@napi-rs/keyring`'s native bindings — no shell-out. Each agent runs
 *  their own copy of this app locally (not a shared hosted server), so
 *  this only ever remembers that one agent's own last URI, on their own
 *  machine's own keychain — same trust boundary as them saving it in their
 *  own password manager. Purely a prefill for `/connect`'s form. */
export function readRememberedUri(): string | null {
  try {
    return new Entry(SERVICE, ACCOUNT).getPassword();
  } catch {
    return null; // nothing stored yet, or no OS credential store is available
  }
}

export function rememberUri(uri: string): void {
  try {
    new Entry(SERVICE, ACCOUNT).setPassword(uri);
  } catch {
    // best-effort — not worth failing the connect flow over
  }
}
