import { Notification, Tray } from "electron";

let notificationTray: Tray | null = null;

export function setNotificationTray(tray: Tray | null) {
  notificationTray = tray;
}

export function showDesktopNotification(title: string, body: string) {
  if (Notification.isSupported()) {
    new Notification({ title, body, urgency: "critical", silent: false }).show();
  }

  if (process.platform === "win32" && notificationTray) {
    notificationTray.displayBalloon({
      title,
      content: body,
      iconType: "info",
      largeIcon: true,
      respectQuietTime: false,
    });
  }
}
