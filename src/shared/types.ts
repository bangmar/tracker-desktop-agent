export type TrackingMode = "Moderate" | "Abstinence";

export type HabitRule = {
  id: string;
  name: string;
  mode: TrackingMode;
  budgetMinutes?: number;
  domains: string[];
  executables: string[];
};

export type ActiveWindowInfo = {
  title: string;
  application: string;
  ownerName: string;
  url?: string;
};

export type ProcessEntry = {
  pid: number;
  name: string;
  path?: string;
  cpu?: number;
  memory?: number;
};

export type DetectionEvent = {
  ruleId: string;
  ruleName: string;
  mode: TrackingMode;
  matchedBy: "domain" | "executable";
  matchedValue: string;
  occurredAt: string;
  activeWindow?: ActiveWindowInfo | null;
};

export type MonitorSnapshot = {
  isMonitoring: boolean;
  lastSyncAt: string | null;
  activeWindow: ActiveWindowInfo | null;
  watchedRulesCount: number;
  recentDetections: DetectionEvent[];
};

export type DesktopAuthStatus = "unauthenticated" | "pending" | "authenticated" | "rejected" | "expired";

export type DesktopConfig = {
  userId: string | null;
  authStatus: DesktopAuthStatus;
  authEmail: string | null;
  authRequestId: string | null;
  authCode: string | null;
  portalUrl: string | null;
  apiBaseUrl: string | null;
  syncToken: string | null;
  pollIntervalMs: number;
  rules: HabitRule[];
};
