export const IPC_CHANNELS = {
  desktopState: "desktop:get-state",
  desktopConfig: "desktop:update-config",
  desktopStart: "desktop:start-monitoring",
  desktopStop: "desktop:stop-monitoring",
  desktopSubscribe: "desktop:subscribe",
  desktopSyncRules: "desktop:sync-rules",
  desktopTestNotification: "desktop:test-notification",
  desktopConfigUpdated: "desktop:config-updated",
  desktopStateUpdated: "desktop:state-updated",
  authOpenLogin: "auth:open-login",
  authOpenRegister: "auth:open-register",
  authLogout: "auth:logout",
} as const;
