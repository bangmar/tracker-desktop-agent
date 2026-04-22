import { Menu, Tray, nativeImage } from "electron";

import type { DesktopAuthStatus } from "../shared/types";

function createTrayIcon() {
  const svg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7" fill="#111827" />
      <circle cx="8" cy="8" r="4.5" fill="#84cc16" />
    </svg>
  `);

  return nativeImage.createFromDataURL(`data:image/svg+xml;charset=utf-8,${svg}`);
}

function authStatusLabel(authStatus: DesktopAuthStatus) {
  switch (authStatus) {
    case "authenticated":
      return "Connected";
    case "pending":
      return "Waiting approval";
    case "rejected":
      return "Rejected";
    case "expired":
      return "Expired";
    default:
      return "Not connected";
  }
}

export function createTray(onOpen: () => void, onToggleMonitoring: () => void, onQuit: () => void) {
  const tray = new Tray(createTrayIcon());

  const update = ({ isMonitoring, authStatus }: { isMonitoring: boolean; authStatus: DesktopAuthStatus }) => {
    tray.setToolTip(
      `Habit Tracker Desktop Agent • ${isMonitoring ? "Active" : "Idle"} • ${authStatusLabel(authStatus)}`,
    );
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open Desktop App", click: onOpen },
        { type: "separator" },
        { label: `Agent: ${isMonitoring ? "Active" : "Idle"}`, enabled: false },
        { label: `Auth: ${authStatusLabel(authStatus)}`, enabled: false },
        {
          label: isMonitoring ? "Stop Monitoring" : "Start Monitoring",
          click: onToggleMonitoring,
        },
        { type: "separator" },
        { label: "Quit", click: onQuit },
      ]),
    );
  };

  update({ isMonitoring: false, authStatus: "unauthenticated" });
  tray.on("click", onOpen);
  tray.on("double-click", onOpen);

  return {
    tray,
    update,
  };
}
