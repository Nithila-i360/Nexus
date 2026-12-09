/** Pure, network-free parsing of Hikvision ISAPI responses. */
import { XMLParser } from 'fast-xml-parser';

export interface HikDeviceInfo {
  model: string;
  serialNumber: string;
  firmwareVersion: string;
  firmwareReleasedDate: string;
}

export interface HikDeviceTime {
  /** ISO 8601 with offset, e.g. `2026-09-24T10:00:00+05:30`. */
  localTime: string;
  /** POSIX-style, e.g. `CST-5:30:00`. */
  timeZone: string;
}

export interface HikUserInfoCount {
  userNumber: number;
  bindFaceUserNumber: number;
  bindFingerprintUserNumber: number;
  bindCardUserNumber: number;
}

export interface HikCardInfoCount {
  cardNumber: number;
}

export interface HikFaceLibCount {
  /** `recordDataNumber` of the `blackFD` library — the enrolled face count. */
  faceRecordNumber: number;
}

export interface HikUserRecord {
  employeeNo: string;
  name: string;
  /** `Valid.beginTime`/`endTime` as the device prints them (local time, no
   *  offset, e.g. `2026-01-01T00:00:00`); null when the device omits them. */
  validFrom: string | null;
  validTo: string | null;
}

export interface HikUserInfoSearchPage {
  responseStatus: string;
  totalMatches: number;
  /** Entries the device returned, including any we dropped for lacking an
   *  `employeeNo`: the amount the next page's position must advance by. */
  returnedCount: number;
  users: HikUserRecord[];
}

/** `System/deviceInfo` is XML even with `?format=json`. */
export function parseDeviceInfoXml(xml: string): HikDeviceInfo | null {
  const parsed = new XMLParser().parse(xml) as {
    DeviceInfo?: Record<string, unknown>;
  };
  const info = parsed.DeviceInfo;
  if (!info || typeof info.model !== 'string') return null;
  return {
    model: info.model,
    serialNumber: String(info.serialNumber ?? ''),
    firmwareVersion: String(info.firmwareVersion ?? ''),
    firmwareReleasedDate: String(info.firmwareReleasedDate ?? ''),
  };
}

export function parseDeviceTimeXml(xml: string): HikDeviceTime | null {
  const parsed = new XMLParser().parse(xml) as {
    Time?: Record<string, unknown>;
  };
  const time = parsed.Time;
  if (!time || typeof time.localTime !== 'string') return null;
  return {
    localTime: time.localTime,
    timeZone: String(time.timeZone ?? ''),
  };
}

/**
 * Devices can put raw control characters inside JSON strings, which
 * `JSON.parse` rejects. Escapes them only inside strings — the whitespace
 * between tokens in formatted responses must stay as-is.
 */
function sanitizeJsonControlChars(raw: string): string {
  let result = '';
  let inString = false;
  let escapedNext = false;
  for (const char of raw) {
    if (inString && char.charCodeAt(0) <= 0x1f) {
      result += `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`;
      continue;
    }
    result += char;
    if (escapedNext) {
      escapedNext = false;
    } else if (char === '\\') {
      escapedNext = true;
    } else if (char === '"') {
      inString = !inString;
    }
  }
  return result;
}

function parseLenientJson(raw: string): unknown | null {
  try {
    return JSON.parse(sanitizeJsonControlChars(raw));
  } catch {
    return null;
  }
}

export function parseUserInfoCount(raw: string): HikUserInfoCount | null {
  const parsed = parseLenientJson(raw) as {
    UserInfoCount?: Record<string, unknown>;
  } | null;
  const count = parsed?.UserInfoCount;
  if (!count || typeof count.userNumber !== 'number') return null;
  return {
    userNumber: count.userNumber,
    bindFaceUserNumber: Number(count.bindFaceUserNumber ?? 0),
    bindFingerprintUserNumber: Number(count.bindFingerprintUserNumber ?? 0),
    bindCardUserNumber: Number(count.bindCardUserNumber ?? 0),
  };
}

export function parseCardInfoCount(raw: string): HikCardInfoCount | null {
  const parsed = parseLenientJson(raw) as {
    CardInfoCount?: Record<string, unknown>;
  } | null;
  const count = parsed?.CardInfoCount;
  return count && typeof count.cardNumber === 'number'
    ? { cardNumber: count.cardNumber }
    : null;
}

export function parseFaceLibCount(raw: string): HikFaceLibCount | null {
  const parsed = parseLenientJson(raw) as {
    FDRecordDataInfo?: Array<Record<string, unknown>>;
  } | null;
  const libraries = parsed?.FDRecordDataInfo;
  if (!Array.isArray(libraries)) return null;
  const blackFd = libraries.find((lib) => lib.faceLibType === 'blackFD');
  return {
    faceRecordNumber: Number(blackFd?.recordDataNumber ?? 0),
  };
}

/** `UserInfo` is an array, a bare object for one match, or absent for none. */
export function parseUserInfoSearch(raw: string): HikUserInfoSearchPage | null {
  const parsed = parseLenientJson(raw) as {
    UserInfoSearch?: {
      responseStatusStrg?: string;
      totalMatches?: number;
      UserInfo?: Record<string, unknown> | Record<string, unknown>[];
    };
  } | null;
  const search = parsed?.UserInfoSearch;
  if (!search || typeof search.responseStatusStrg !== 'string') return null;
  const rawUsers = search.UserInfo;
  const list = Array.isArray(rawUsers) ? rawUsers : rawUsers ? [rawUsers] : [];
  return {
    responseStatus: search.responseStatusStrg,
    totalMatches: Number(search.totalMatches ?? 0),
    returnedCount: list.length,
    users: list.flatMap((user) => {
      if (typeof user.employeeNo !== 'string') return [];
      const valid = (user.Valid ?? {}) as Record<string, unknown>;
      const text = (value: unknown) =>
        typeof value === 'string' && value ? value : null;
      return [
        {
          employeeNo: user.employeeNo,
          name: String(user.name ?? ''),
          validFrom: text(valid.beginTime),
          validTo: text(valid.endTime),
        },
      ];
    }),
  };
}

export interface HikCardRecord {
  employeeNo: string;
  cardNo: string;
  /** e.g. `normalCard`; null when the device omits it. */
  cardType: string | null;
  /** As the device prints it (a flag, not always a boolean); null if absent. */
  leaderCard: string | null;
}

export interface HikCardInfoSearchPage {
  responseStatus: string;
  totalMatches: number;
  /** Entries the device returned, including any we dropped: the amount the
   *  next page's position must advance by. */
  returnedCount: number;
  cards: HikCardRecord[];
}

/** `CardInfo` is an array, a bare object for one match, or absent for none. */
export function parseCardInfoSearch(raw: string): HikCardInfoSearchPage | null {
  const parsed = parseLenientJson(raw) as {
    CardInfoSearch?: {
      responseStatusStrg?: string;
      totalMatches?: number;
      CardInfo?: Record<string, unknown> | Record<string, unknown>[];
    };
  } | null;
  const search = parsed?.CardInfoSearch;
  if (!search || typeof search.responseStatusStrg !== 'string') return null;
  const rawCards = search.CardInfo;
  const list = Array.isArray(rawCards) ? rawCards : rawCards ? [rawCards] : [];
  const text = (value: unknown) =>
    value === undefined || value === null || value === ''
      ? null
      : String(value);
  return {
    responseStatus: search.responseStatusStrg,
    totalMatches: Number(search.totalMatches ?? 0),
    returnedCount: list.length,
    cards: list.flatMap((card) =>
      typeof card.employeeNo === 'string' && typeof card.cardNo === 'string'
        ? [
            {
              employeeNo: card.employeeNo,
              cardNo: card.cardNo,
              cardType: text(card.cardType),
              leaderCard: text(card.leaderCard),
            },
          ]
        : [],
    ),
  };
}
