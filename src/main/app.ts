import { app, BrowserWindow, Tray } from "electron";

import { getDesktopConfig, onDesktopConfigUpdated } from "./config";
import { registerIpcHandlers } from "./ipc";
import { monitoringService } from "./monitoring";
import { setNotificationTray } from "./notifications";
import { syncDesktopRules } from "./sync";
import { createTray } from "./tray";
import { createMainWindow } from "./window";

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let updateTray: ((state: { isMonitoring: boolean; authStatus: import("../shared/types").DesktopAuthStatus }) => void) | null = null;

export async function bootstrapDesktopApp() {
  if (process.platform === "win32") {
    app.setAppUserModelId("ai.factory.habit-tracker.desktop");
  }

  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on("second-instance", () => {
    if (!mainWindow) {
      return;
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    mainWindow.show();
    mainWindow.focus();
  });

  await app.whenReady();
  registerIpcHandlers(() => mainWindow);
  mainWindow = createMainWindow();
  const trayController = createTray(
    () => mainWindow?.show(),
    () => {
      if (monitoringService.getSnapshot().isMonitoring) {
        monitoringService.stop();
        return;
      }

      monitoringService.start();
    },
    () => app.quit(),
  );
  tray = trayController.tray;
  setNotificationTray(tray);
  updateTray = trayController.update;

  const syncTrayState = () => {
    updateTray?.({
      isMonitoring: monitoringService.getSnapshot().isMonitoring,
      authStatus: getDesktopConfig().authStatus,
    });
  };

  monitoringService.attachWindow(mainWindow);
  if (getDesktopConfig().authStatus === "authenticated") {
    await syncDesktopRules().catch(() => {
      return null;
    });
  }
  syncTrayState();
  monitoringService.onSnapshotUpdated(() => {
    syncTrayState();
  });
  onDesktopConfigUpdated((config) => {
    if (config.authStatus !== "authenticated" && monitoringService.getSnapshot().isMonitoring) {
      monitoringService.stop();
    }

    syncTrayState();
  });

  mainWindow.on("close", (event) => {
    if (isQuitting) {
      return;
    }

    event.preventDefault();
    mainWindow?.hide();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
      return;
    }

    mainWindow?.show();
  });

  app.on("before-quit", () => {
    isQuitting = true;
    monitoringService.stop();
    syncTrayState();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      return;
    }

    app.quit();
  });
}
