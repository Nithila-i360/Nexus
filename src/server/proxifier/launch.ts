import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type LaunchPlan = { cmd: string; args: string[]; wait: boolean };

/** How to hand `file` to Proxifier on this platform, or `null` if we can't.
 *  - macOS: `open -a` reuses the running instance, adds the profile and
 *    makes it active (Proxifier asks for confirmation).
 *  - Windows: documented `Proxifier.exe <file> silent-load`; it never exits
 *    while Proxifier runs, so we don't wait on it.
 *    ponytail: unverified on a real Windows install, standard install dirs
 *    only — add a registry lookup / path override if one turns up elsewhere. */
export function planLaunch(
  file: string,
  platform: NodeJS.Platform = process.platform,
  env: Record<string, string | undefined> = process.env,
  exists: (path: string) => boolean = existsSync,
): LaunchPlan | null {
  if (platform === 'darwin') {
    return { cmd: 'open', args: ['-a', 'Proxifier', file], wait: true };
  }
  if (platform === 'win32') {
    const exe = [env['ProgramFiles'], env['ProgramFiles(x86)']]
      .filter((dir): dir is string => Boolean(dir))
      .map((dir) => join(dir, 'Proxifier', 'Proxifier.exe'))
      .find(exists);
    return exe ? { cmd: exe, args: [file, 'silent-load'], wait: false } : null;
  }
  return null;
}

function run({ cmd, args, wait }: LaunchPlan): Promise<void> {
  return new Promise((resolve, reject) => {
    if (wait) {
      execFile(cmd, args, (error) => (error ? reject(error) : resolve()));
      return;
    }
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/** Writes `profile` to a private per-user dir and hands it to Proxifier.
 *  `filename` must be a bare, already-sanitised name. Returns `false` when
 *  this platform/install isn't supported; throws if the launch itself fails. */
export async function launchProxifierProfile(
  filename: string,
  profile: string,
): Promise<boolean> {
  if (!/^[a-z0-9-]*\.nexus\.[a-f\d]{24}\.ppx$/i.test(filename)) {
    throw new Error('Invalid profile filename');
  }
  const dir = join(tmpdir(), 'nexus-proxifier');
  const file = join(dir, filename);
  const plan = planLaunch(file);
  if (!plan) return false;
  await mkdir(dir, { recursive: true, mode: 0o700 });
  // Atomic replace: the filename is stable per device, so concurrent launches
  // must never expose a half-written file to Proxifier.
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(tmp, profile, { mode: 0o600 });
  await rename(tmp, file);
  await run(plan);
  return true;
}
