import { contextBridge, ipcRenderer } from "electron";

import { IPC_CHANNELS } from "../shared/events";
import type { DesktopConfig, MonitorSnapshot } from "../shared/types";

const desktopApi = {
  getState: () => ipcRenderer.invoke(IPC_CHANNELS.desktopState) as Promise<MonitorSnapshot>,
  getConfig: () => ipcRenderer.invoke(IPC_CHANNELS.desktopSubscribe) as Promise<DesktopConfig>,
  updateConfig: (config: Partial<DesktopConfig>) => ipcRenderer.invoke(IPC_CHANNELS.desktopConfig, config),
  openLogin: (email?: string) => ipcRenderer.invoke(IPC_CHANNELS.authOpenLogin, email),
  openRegister: () => ipcRenderer.invoke(IPC_CHANNELS.authOpenRegister),
  logout: () => ipcRenderer.invoke(IPC_CHANNELS.authLogout),
  startMonitoring: () => ipcRenderer.invoke(IPC_CHANNELS.desktopStart) as Promise<MonitorSnapshot>,
  stopMonitoring: () => ipcRenderer.invoke(IPC_CHANNELS.desktopStop) as Promise<MonitorSnapshot>,
  syncRules: () => ipcRenderer.invoke(IPC_CHANNELS.desktopSyncRules) as Promise<DesktopConfig>,
  testNotification: () => ipcRenderer.invoke(IPC_CHANNELS.desktopTestNotification) as Promise<void>,
  onStateUpdated: (callback: (snapshot: MonitorSnapshot) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: MonitorSnapshot) => callback(snapshot);
    ipcRenderer.on(IPC_CHANNELS.desktopStateUpdated, listener);

    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.desktopStateUpdated, listener);
    };
  },
  onConfigUpdated: (callback: (config: DesktopConfig) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, config: DesktopConfig) => callback(config);
    ipcRenderer.on(IPC_CHANNELS.desktopConfigUpdated, listener);

    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.desktopConfigUpdated, listener);
    };
  },
};

contextBridge.exposeInMainWorld("desktopApi", desktopApi);

declare global {
  interface Window {
    desktopApi: typeof desktopApi & {
      syncRules?: () => Promise<DesktopConfig>;
      testNotification?: () => Promise<void>;
    };
  }
}
