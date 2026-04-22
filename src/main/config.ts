import type StoreType from "electron-store";

import type { DesktopConfig } from "../shared/types";

const ElectronStoreModule = require("electron-store") as {
  default?: typeof StoreType;
};

const Store = (ElectronStoreModule.default ?? ElectronStoreModule) as typeof StoreType;

const listeners = new Set<(config: DesktopConfig) => void>();

const defaultRules: DesktopConfig["rules"] = [];

const defaultConfig: DesktopConfig = {
  userId: null,
  authStatus: "unauthenticated",
  authEmail: null,
  authRequestId: null,
  authCode: null,
  portalUrl: process.env.DESKTOP_PORTAL_URL ?? "http://localhost:3000/portal",
  apiBaseUrl: null,
  syncToken: null,
  pollIntervalMs: 5000,
  rules: defaultRules,
};

const store = new Store<DesktopConfig>({
  defaults: defaultConfig,
  name: "tracker-desktop-config",
});

function normalizeDesktopConfig(config: DesktopConfig): DesktopConfig {
  const hasActiveSession = Boolean(config.syncToken && config.apiBaseUrl);

  if (config.authStatus === "authenticated" && !hasActiveSession) {
    return {
      ...config,
      authStatus: "unauthenticated",
      userId: null,
      authRequestId: null,
      authCode: null,
      authEmail: hasActiveSession ? config.authEmail : null,
      apiBaseUrl: null,
      syncToken: null,
      rules: defaultRules,
    } satisfies DesktopConfig;
  }

  if (config.authStatus !== "authenticated" && config.rules.length === 0) {
    return config;
  }

  if (config.authStatus !== "authenticated") {
    return {
      ...config,
      rules: defaultRules,
    } satisfies DesktopConfig;
  }

  return config;
}

function commitDesktopConfig(nextConfig: DesktopConfig) {
  store.store = nextConfig;
  listeners.forEach((listener) => listener(nextConfig));
  return nextConfig;
}

const normalizedInitialConfig = normalizeDesktopConfig(store.store);
if (JSON.stringify(normalizedInitialConfig) !== JSON.stringify(store.store)) {
  store.store = normalizedInitialConfig;
}

export function getDesktopConfig(): DesktopConfig {
  const normalized = normalizeDesktopConfig(store.store);
  if (JSON.stringify(normalized) !== JSON.stringify(store.store)) {
    store.store = normalized;
  }

  return normalized;
}

export function updateDesktopConfig(nextConfig: Partial<DesktopConfig>): DesktopConfig {
  const merged = normalizeDesktopConfig({
    ...store.store,
    ...nextConfig,
  } satisfies DesktopConfig);

  return commitDesktopConfig(merged);
}

export function invalidateDesktopSession(status: Extract<DesktopConfig["authStatus"], "unauthenticated" | "expired" | "rejected"> = "unauthenticated") {
  return updateDesktopConfig({
    userId: null,
    authStatus: status,
    authRequestId: null,
    authCode: null,
    apiBaseUrl: null,
    syncToken: null,
    rules: defaultRules,
  });
}

export function resetDesktopRules() {
  return updateDesktopConfig({ rules: defaultRules });
}

export function onDesktopConfigUpdated(listener: (config: DesktopConfig) => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
