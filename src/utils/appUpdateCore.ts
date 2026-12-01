import type { ReleaseNoteEntry } from '../types/releaseNotes';

export type UpdateCheckOutcome =
  | 'update-available'
  | 'up-to-date'
  | 'offline'
  | 'error';

export type UpdateCheckStatus = 'idle' | 'checking' | UpdateCheckOutcome;

export interface VersionManifest {
  version?: string;
  buildId?: string;
  buildTime?: string;
  releaseNotes?: Partial<ReleaseNoteEntry> | null;
}

export interface UpdateCheckResult {
  status: UpdateCheckOutcome;
  remoteVersion: string | null;
  remoteReleaseNotes: ReleaseNoteEntry | null;
}

export interface UpdateApplyResult {
  ok: boolean;
  error?: string;
}

export const SEEN_VERSION_KEY = 'goldledger.seenVersion';
export const JUST_UPDATED_KEY = 'goldledger.justUpdatedFrom';
export const VERSION_FETCH_TIMEOUT_MS = 8_000;
export const PREFLIGHT_TIMEOUT_MS = 8_000;

export function normalizeVersionTag(version: string | null | undefined): string {
  const cleaned = String(version ?? '').trim().replace(/^v/i, '');
  return cleaned ? `v${cleaned}` : '';
}

function sanitizeNoteList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);
}

export function normalizeReleaseNote(
  raw: Partial<ReleaseNoteEntry> | null | undefined,
  fallbackVersion?: string | null
): ReleaseNoteEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const version = normalizeVersionTag(raw.version || fallbackVersion);
  const changed = sanitizeNoteList(raw.changed);
  const added = sanitizeNoteList(raw.added);
  const summary = typeof raw.summary === 'string' ? raw.summary.trim() : undefined;
  const date = typeof raw.date === 'string' ? raw.date.trim() : undefined;
  if (!version || (!changed.length && !added.length && !summary)) return null;
  return { version, date, summary, changed, added };
}

export function parseVersionParts(version: string | null | undefined): number[] | null {
  if (!version) return null;
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0];
  if (!cleaned) return null;
  const rawParts = cleaned.split('.');
  if (rawParts.length < 2 || rawParts.some((part) => !/^\d+$/.test(part))) {
    return null;
  }
  const parts = rawParts.map((part) => Number.parseInt(part, 10));
  if (parts.some((n) => !Number.isSafeInteger(n) || n < 0)) {
    return null;
  }
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, ...parts.slice(3)];
}

function isZeroEpochScheme(parts: number[] | null): boolean {
  return Boolean(parts && parts[0] === 0 && (parts[1] ?? 0) >= 100_000);
}

export function isNewerVersion(
  remote: string | null | undefined,
  current: string | null | undefined,
  remoteBuildTime?: string | null,
  currentBuildTime?: string | null
): boolean {
  const remoteNorm = normalizeVersionTag(remote);
  const currentNorm = normalizeVersionTag(current);
  if (!remoteNorm) return false;
  if (remoteNorm === currentNorm) return false;

  const remoteParts = parseVersionParts(remoteNorm);
  const currentParts = parseVersionParts(currentNorm);

  if (remoteParts && currentParts) {
    const remoteIsNewEpoch = isZeroEpochScheme(remoteParts);
    const currentIsNewEpoch = isZeroEpochScheme(currentParts);
    if (remoteIsNewEpoch && !currentIsNewEpoch) return true;
    if (!remoteIsNewEpoch && currentIsNewEpoch) return false;

    const len = Math.max(remoteParts.length, currentParts.length);
    for (let i = 0; i < len; i += 1) {
      const r = remoteParts[i] ?? 0;
      const c = currentParts[i] ?? 0;
      if (r > c) return true;
      if (r < c) return false;
    }
    return false;
  }

  if (remoteBuildTime && currentBuildTime) {
    const rMs = Date.parse(remoteBuildTime);
    const cMs = Date.parse(currentBuildTime);
    if (Number.isFinite(rMs) && Number.isFinite(cMs) && rMs !== cMs) {
      return rMs > cMs;
    }
  }
  return Boolean(currentNorm && remoteNorm !== currentNorm);
}

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function fetchWithTimeout(
  fetchFn: FetchLike,
  url: string,
  init: RequestInit = {},
  timeoutMs = VERSION_FETCH_TIMEOUT_MS
): Promise<Response> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (ctrl && timeoutMs > 0) {
    timer = setTimeout(() => ctrl.abort(), timeoutMs);
  }
  try {
    return await fetchFn(url, {
      ...init,
      signal: ctrl?.signal ?? init.signal,
    });
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function fetchVersionManifest(
  fetchFn: FetchLike,
  baseUrl: string,
  timeoutMs = VERSION_FETCH_TIMEOUT_MS
): Promise<{ ok: true; data: VersionManifest } | { ok: false; reason: 'http' | 'invalid' | 'network' }> {
  try {
    const versionUrl = `${baseUrl}version.json?t=${Date.now()}`;
    const response = await fetchWithTimeout(
      fetchFn,
      versionUrl,
      {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      },
      timeoutMs
    );
    if (!response || !response.ok) {
      return { ok: false, reason: 'http' };
    }
    const data = (await response.json()) as VersionManifest;
    if (!data || typeof data !== 'object' || !data.version) {
      return { ok: false, reason: 'invalid' };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

export interface SafeUpdateActivationOptions {
  fetchFn: FetchLike;
  baseUrl: string;
  currentVersion: string;
  remoteVersion: string | null;
  isOnline: () => boolean;
  cachesApi?: CacheStorage | null;
  swApi?: {
    getRegistrations: () => Promise<readonly ServiceWorkerRegistration[]>;
  } | null;
  extraRegistrations?: ServiceWorkerRegistration[];
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null;
  reloadPage: () => void;
  timeoutMs?: number;
  installWaitMs?: number;
}

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-cache, no-store, must-revalidate',
  Pragma: 'no-cache',
};

/**
 * Verifies server reachability and valid responses for version.json + entry HTML files
 * BEFORE wiping any caches or unregistering service workers.
 * This guarantees offline PWA resilience is never destroyed if the network drops mid-update.
 */
export async function performSafeUpdateActivation(
  opts: SafeUpdateActivationOptions
): Promise<UpdateApplyResult> {
  if (!opts.isOnline()) {
    return {
      ok: false,
      error: 'برای دریافت و نصب نسخه جدید، اتصال اینترنت برقرار نیست.',
    };
  }

  const timeoutMs = opts.timeoutMs ?? PREFLIGHT_TIMEOUT_MS;
  const manifestRes = await fetchVersionManifest(opts.fetchFn, opts.baseUrl, timeoutMs);
  if (!manifestRes.ok) {
    return {
      ok: false,
      error: 'ارتباط با سرور برای دریافت نسخه جدید برقرار نشد. نسخه فعلی و اطلاعات شما دست‌نخورده باقی ماند.',
    };
  }

  const targetVer = manifestRes.data.version || opts.remoteVersion || opts.currentVersion;
  const nonce = Date.now();
  const hostProbeUrl = `${opts.baseUrl}?_chk=${nonce}`;
  const ledgerProbeUrl = `${opts.baseUrl}ledger/app.html?_chk=${nonce}&v=${encodeURIComponent(targetVer)}`;

  try {
    const [hostProbe, ledgerProbe] = await Promise.all([
      fetchWithTimeout(
        opts.fetchFn,
        hostProbeUrl,
        { cache: 'no-store', headers: NO_CACHE_HEADERS },
        timeoutMs
      ),
      fetchWithTimeout(
        opts.fetchFn,
        ledgerProbeUrl,
        { cache: 'no-store', headers: NO_CACHE_HEADERS },
        timeoutMs
      ),
    ]);

    if (!hostProbe.ok || !ledgerProbe.ok) {
      return {
        ok: false,
        error: 'فایل‌های نسخه جدید از سرور قابل دریافت نیستند. نسخه فعلی شما حفظ شد.',
      };
    }
  } catch {
    return {
      ok: false,
      error: 'پاسخی از سرور دریافت نشد؛ اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.',
    };
  }

  // Preflight passed: safe to record post-update marker and replace cached app files
  try {
    opts.storage?.setItem(JUST_UPDATED_KEY, normalizeVersionTag(opts.currentVersion));
  } catch {
    // Ignore storage quota/access errors
  }

  const clearAllCaches = async () => {
    if (!opts.cachesApi) return;
    try {
      const keys = await opts.cachesApi.keys();
      await Promise.all(keys.map((k) => opts.cachesApi!.delete(k)));
    } catch {
      // Best effort
    }
  };

  await clearAllCaches();

  if (opts.swApi) {
    try {
      const regs = [...(await opts.swApi.getRegistrations())];
      for (const extra of opts.extraRegistrations ?? []) {
        if (extra && !regs.includes(extra)) regs.push(extra);
      }

      await Promise.all(
        regs.map((reg) =>
          reg.update().catch(() => {
            // Ignore transient SW update errors
          })
        )
      );

      const waitMs = opts.installWaitMs ?? 1800;
      await Promise.all(
        regs.map((reg) => {
          const installing = reg.installing;
          if (!installing || reg.waiting) return Promise.resolve();
          return new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, waitMs);
            const onStateChange = () => {
              if (installing.state === 'installed' || installing.state === 'redundant') {
                clearTimeout(timer);
                installing.removeEventListener('statechange', onStateChange);
                resolve();
              }
            };
            installing.addEventListener('statechange', onStateChange);
          });
        })
      );

      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
    } catch {
      // Proceed with cache-busted reload
    }
  }

  await clearAllCaches();

  const primeReload = async (url: string) => {
    try {
      await fetchWithTimeout(
        opts.fetchFn,
        url,
        { cache: 'reload', headers: NO_CACHE_HEADERS },
        2500
      );
    } catch {
      // Best effort since preflight already verified reachability
    }
  };

  await Promise.all([
    primeReload(opts.baseUrl),
    primeReload(`${opts.baseUrl}ledger/app.html?v=${encodeURIComponent(targetVer)}`),
  ]);

  opts.reloadPage();
  return { ok: true };
}
