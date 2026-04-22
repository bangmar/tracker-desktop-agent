import { ipcMain } from "electron";

import { IPC_CHANNELS } from "../shared/events";
import type { DesktopConfig } from "../shared/types";
import { logoutPortalAuth, openPortalLogin, openPortalRegister } from "./auth";
import { getDesktopConfig, onDesktopConfigUpdated, updateDesktopConfig } from "./config";
import { monitoringService } from "./monitoring";
import { showDesktopNotification } from "./notifications";
import { syncDesktopRules } from "./sync";

export function registerIpcHandlers(mainWindowProvider: () => Electron.BrowserWindow | null) {
  onDesktopConfigUpdated((config) => {
    mainWindowProvider()?.webContents.send(IPC_CHANNELS.desktopConfigUpdated, config);
  });

  ipcMain.handle(IPC_CHANNELS.desktopState, () => monitoringService.getSnapshot());
  ipcMain.handle(IPC_CHANNELS.desktopConfig, (_, nextConfig: Partial<DesktopConfig>) =>
    updateDesktopConfig(nextConfig),
  );
  ipcMain.handle(IPC_CHANNELS.authOpenLogin, (_, email?: string) => openPortalLogin(email));
  ipcMain.handle(IPC_CHANNELS.authOpenRegister, () => openPortalRegister());
  ipcMain.handle(IPC_CHANNELS.authLogout, () => logoutPortalAuth());
  ipcMain.handle(IPC_CHANNELS.desktopStart, () => {
    monitoringService.start();
    return monitoringService.getSnapshot();
  });
  ipcMain.handle(IPC_CHANNELS.desktopStop, () => {
    monitoringService.stop();
    return monitoringService.getSnapshot();
  });
  ipcMain.handle(IPC_CHANNELS.desktopSubscribe, () => getDesktopConfig());
  ipcMain.handle(IPC_CHANNELS.desktopSyncRules, async () => {
    await syncDesktopRules();
    return getDesktopConfig();
  });
  ipcMain.handle(IPC_CHANNELS.desktopTestNotification, async () => {
    showDesktopNotification(
      "Habit Tracker test notification",
      "Jika pesan ini muncul, desktop notification sudah aktif.",
    );
  });
}
