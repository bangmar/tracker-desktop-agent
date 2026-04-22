import type { ActiveWindowInfo, HabitRule } from "../shared/types";
import { getDesktopConfig, invalidateDesktopSession, resetDesktopRules, updateDesktopConfig } from "./config";

type DesktopRuleResponse = {
  rules?: HabitRule[];
};

type DesktopStatusPayload = {
  isMonitoring: boolean;
  watchedRulesCount: number;
  lastSyncAt: string | null;
  activeWindow: ActiveWindowInfo | null;
};

type AlertPayload = {
  title: string;
  category: string;
  severity: "Critical" | "High" | "Medium";
  message: string;
  resolution: string;
  source?: "desktop-notification" | "manual-test";
  deliveryStatus?: "sent" | "pending" | "failed";
  timestamp?: string;
};

function invalidateSessionFromUnauthorized() {
  resetDesktopRules();
  invalidateDesktopSession("expired");
}

export async function syncDesktopRules() {
  const config = getDesktopConfig();
  if (!config.apiBaseUrl || !config.syncToken) {
    invalidateSessionFromUnauthorized();
    return [];
  }

  const response = await fetch(`${config.apiBaseUrl}/api/desktop/rules`, {
    headers: {
      Authorization: `Bearer ${config.syncToken}`,
    },
  });
  const data = (await response.json().catch(() => ({}))) as DesktopRuleResponse & {
    message?: string;
  };

  if (!response.ok) {
    if (response.status === 401) {
      invalidateSessionFromUnauthorized();
    }

    throw new Error(data.message ?? "Failed to sync desktop rules.");
  }

  const rules = Array.isArray(data.rules) ? data.rules : [];
  updateDesktopConfig({ rules });
  return rules;
}

export class SyncService {
  private lastSyncAt: string | null = null;

  getLastSyncAt() {
    return this.lastSyncAt;
  }

  async syncDesktopStatus(payload: DesktopStatusPayload) {
    const config = getDesktopConfig();
    if (!config.apiBaseUrl || !config.syncToken) {
      return;
    }

    const response = await fetch(`${config.apiBaseUrl}/api/desktop/status`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.syncToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (response.status === 401) {
      invalidateSessionFromUnauthorized();
      throw new Error("Desktop session expired.");
    }
  }

  async syncAlert(payload: AlertPayload) {
    const config = getDesktopConfig();
    if (!config.apiBaseUrl || !config.syncToken) {
      return;
    }

    const response = await fetch(`${config.apiBaseUrl}/api/alerts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.syncToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (response.status === 401) {
      invalidateSessionFromUnauthorized();
      throw new Error("Desktop session expired.");
    }
  }

  async syncRecentEvents(payload?: { isMonitoring: boolean; watchedRulesCount: number; activeWindow: ActiveWindowInfo | null }) {
    const config = getDesktopConfig();
    if (!config.apiBaseUrl || !config.syncToken) {
      return;
    }

    await syncDesktopRules();
    this.lastSyncAt = new Date().toISOString();

    if (payload) {
      await this.syncDesktopStatus({
        isMonitoring: payload.isMonitoring,
        watchedRulesCount: payload.watchedRulesCount,
        activeWindow: payload.activeWindow,
        lastSyncAt: this.lastSyncAt,
      });
    }
  }
}
