import { app, shell } from "electron";

import { getDesktopConfig, invalidateDesktopSession, resetDesktopRules, updateDesktopConfig } from "./config";
import { syncDesktopRules } from "./sync";

let authPollTimer: NodeJS.Timeout | null = null;

function getPortalUrl() {
  const fromConfig = getDesktopConfig().portalUrl;
  return fromConfig ?? process.env.DESKTOP_PORTAL_URL ?? "http://localhost:3000/portal";
}

function getApiBaseFromPortal() {
  const portalUrl = new URL(getPortalUrl());
  return portalUrl.origin;
}

function stopAuthPolling() {
  if (authPollTimer) {
    clearInterval(authPollTimer);
    authPollTimer = null;
  }
}

async function pollDesktopAuthRequest(requestId: string, code: string) {
  const response = await fetch(`${getApiBaseFromPortal()}/api/desktop/auth/request/${encodeURIComponent(requestId)}?code=${encodeURIComponent(code)}`);
  const data = await response.json();

  if (!response.ok) {
    stopAuthPolling();
    invalidateDesktopSession("expired");
    return;
  }

  if (data.status === "approved") {
    stopAuthPolling();

    updateDesktopConfig({
      authStatus: "authenticated",
      authEmail: data.approvedByEmail ?? getDesktopConfig().authEmail,
      userId: data.userId ?? null,
      syncToken: data.desktopAuthToken ?? null,
      authRequestId: null,
      authCode: null,
      apiBaseUrl: getApiBaseFromPortal(),
    });
    await syncDesktopRules().catch(() => {
      return null;
    });
    app.setLoginItemSettings({
      openAtLogin: true,
      openAsHidden: true,
    });
    return;
  }

  if (data.status === "rejected") {
    stopAuthPolling();
    invalidateDesktopSession("rejected");
    return;
  }

  if (data.status === "expired") {
    stopAuthPolling();
    invalidateDesktopSession("expired");
  }
}

export async function openPortalLogin(email?: string) {
  const response = await fetch(`${getApiBaseFromPortal()}/api/desktop/auth/request`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      emailHint: email?.trim() || undefined,
      deviceLabel: "Habit Tracker Desktop",
    }),
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message ?? "Failed to create desktop auth request.");
  }

  const confirmationUrl = new URL(data.confirmationUrl, getApiBaseFromPortal());
  updateDesktopConfig({
    authStatus: "pending",
    authEmail: email?.trim() || getDesktopConfig().authEmail,
    authRequestId: data.requestId,
    authCode: data.code,
  });

  stopAuthPolling();

  authPollTimer = setInterval(() => {
    void pollDesktopAuthRequest(data.requestId, data.code);
  }, 3000);
  void pollDesktopAuthRequest(data.requestId, data.code);

  return shell.openExternal(confirmationUrl.toString());
}

export function logoutPortalAuth() {
  stopAuthPolling();
  invalidateDesktopSession("unauthenticated");
  resetDesktopRules();
  app.setLoginItemSettings({
    openAtLogin: false,
    openAsHidden: false,
  });
}

export function openPortalRegister() {
  const portalUrl = new URL(getPortalUrl());
  portalUrl.searchParams.set("desktop", "1");
  portalUrl.searchParams.set("mode", "register");

  return shell.openExternal(portalUrl.toString());
}
