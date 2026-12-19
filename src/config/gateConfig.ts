export interface GateAccount {
  id: string;
  displayName: string;
  handle: string;
  screenName: string;
  url: string;
  intentUrl: string;
  avatar: string;
  bio: string;
  verified: boolean;
}

export const GATE_CONFIG = {
  requiredPostUrl: 'https://x.com/Forhanvv/status/2134347115753324700',

  requiredPostPreview: {
    authorName: 'Forha',
    authorHandle: '@Forhanvv',
    authorAvatar: '/forhanvv-avatar.jpg',
    excerpt:
      'this is a f*cking goldmine of every viral site X ever bookmarked — 364 sites across 12 topics (AI, 4K streaming, UI motion kits, OSINT + opt-in 18+ vault).',
  },

  accounts: [
    {
      id: 'forhanvv',
      displayName: 'Forha',
      handle: '@Forhanvv',
      screenName: 'Forhanvv',
      url: 'https://x.com/Forhanvv',
      intentUrl: 'https://x.com/intent/follow?screen_name=Forhanvv',
      avatar: '/forhanvv-avatar.jpg',
      bio: 'Curated viral X tools & drops',
      verified: true,
    },
    {
      id: 'itsawful911',
      displayName: 'awful',
      handle: '@itsawful911',
      screenName: 'itsawful911',
      url: 'https://x.com/itsawful911',
      intentUrl: 'https://x.com/intent/follow?screen_name=itsawful911',
      avatar: '/awful-avatar.png',
      bio: 'gaming hacks · AI models explorer · Solo Dev',
      verified: true,
    },
  ] as [GateAccount, GateAccount],

  storageKey: 'bookmark_vault_unlocked_v3',
  followStorageKey: 'bookmark_vault_follows_v3',
} as const;

const STATUS_URL_REGEX =
  /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/[A-Za-z0-9_]{1,30}\/status\/(\d{5,25})(?:\/.*)?(?:\?.*)?$/i;

export function extractPostStatusId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const match = trimmed.match(STATUS_URL_REGEX);
  return match ? match[1] : null;
}

export interface PostValidationResult {
  valid: boolean;
  reason?: string;
}

export function validatePastedPostUrl(input: string): PostValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Paste the link to the X post you came from.' };
  }

  const inputId = extractPostStatusId(trimmed);
  if (!inputId) {
    return {
      valid: false,
      reason: 'That does not look like a valid X post link.',
    };
  }

  const required = GATE_CONFIG.requiredPostUrl.trim();
  if (required) {
    const requiredId = extractPostStatusId(required);
    if (requiredId && inputId !== requiredId) {
      return {
        valid: false,
        reason: 'No resource is tied to this link.',
      };
    }
    if (!requiredId && trimmed.toLowerCase() !== required.toLowerCase()) {
      return {
        valid: false,
        reason: 'No resource is tied to this link.',
      };
    }
  }

  return { valid: true };
}
