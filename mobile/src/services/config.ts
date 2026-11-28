import AsyncStorage from '@react-native-async-storage/async-storage';

const API_CONFIG_STORAGE_KEY = '@eureka/api_config_v2';

export interface ApiConfig {
  useMock: boolean;
  apiBaseUrl: string;
  inviteCode: string;
}

export const DEFAULT_USE_MOCK = false;

export const DEFAULT_API_BASE_URL =
  (typeof process !== 'undefined' &&
    process.env?.EXPO_PUBLIC_API_URL?.trim()) ||
  'https://95.140.148.2';

export const DEFAULT_INVITE_CODE =
  (typeof process !== 'undefined' &&
    process.env?.EXPO_PUBLIC_TUTOR_INVITE?.trim()) ||
  '';

export function normalizeApiBaseUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/+$/, '');
}

export let USE_MOCK: boolean = DEFAULT_USE_MOCK;
export let API_BASE_URL: string = normalizeApiBaseUrl(DEFAULT_API_BASE_URL);
export let INVITE_CODE: string = DEFAULT_INVITE_CODE;

let isLoaded = false;
let loadPromise: Promise<ApiConfig> | null = null;
const listeners = new Set<(config: ApiConfig) => void>();

function notifyListeners(): void {
  const snapshot = getApiConfig();
  listeners.forEach(listener => {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getApiConfig(): ApiConfig {
  return {
    useMock: USE_MOCK,
    apiBaseUrl: API_BASE_URL,
    inviteCode: INVITE_CODE,
  };
}

export function subscribeApiConfig(
  listener: (config: ApiConfig) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function loadApiConfig(): Promise<ApiConfig> {
  if (isLoaded) {
    return getApiConfig();
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(API_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ApiConfig>;
        if (typeof parsed.useMock === 'boolean') {
          USE_MOCK = parsed.useMock;
        }
        if (typeof parsed.apiBaseUrl === 'string') {
          const normalized = normalizeApiBaseUrl(parsed.apiBaseUrl);
          if (normalized) {
            API_BASE_URL = normalized;
          }
        }
        if (typeof parsed.inviteCode === 'string') {
          INVITE_CODE = parsed.inviteCode.trim();
        }
      }
    } catch {
      // Keep defaults if AsyncStorage is unavailable or corrupted
    } finally {
      isLoaded = true;
      loadPromise = null;
      notifyListeners();
    }
    return getApiConfig();
  })();

  return loadPromise;
}

export async function saveApiConfig(
  partial: Partial<ApiConfig>,
): Promise<ApiConfig> {
  await loadApiConfig();

  if (typeof partial.useMock === 'boolean') {
    USE_MOCK = partial.useMock;
  }
  if (typeof partial.apiBaseUrl === 'string') {
    const normalized = normalizeApiBaseUrl(partial.apiBaseUrl);
    API_BASE_URL = normalized || normalizeApiBaseUrl(DEFAULT_API_BASE_URL);
  }
  if (typeof partial.inviteCode === 'string') {
    INVITE_CODE = partial.inviteCode.trim();
  }

  const next = getApiConfig();
  try {
    await AsyncStorage.setItem(API_CONFIG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors so runtime state still updates
  }
  notifyListeners();
  return next;
}
