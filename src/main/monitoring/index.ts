import { BrowserWindow } from "electron";

import { IPC_CHANNELS } from "../../shared/events";

import type { MonitorSnapshot } from "../../shared/types";
import { getDesktopConfig } from "../config";
import { showDesktopNotification } from "../notifications";
import { SyncService } from "../sync";
import { getActiveWindowSnapshot } from "./activeWindow";
import { getRunningProcesses } from "./processList";
import { evaluateRules } from "./rulesEngine";
import { SessionTracker } from "./sessionTracker";

export class MonitoringService {
  private intervalId: NodeJS.Timeout | null = null;
  private currentWindow: BrowserWindow | null = null;
  private readonly listeners = new Set<(snapshot: MonitorSnapshot) => void>();
  private currentSnapshot: MonitorSnapshot = {
    isMonitoring: false,
    lastSyncAt: null,
    activeWindow: null,
    watchedRulesCount: getDesktopConfig().rules.length,
    recentDetections: [],
  };
  private readonly sessionTracker = new SessionTracker();
  private readonly syncService = new SyncService();

  attachWindow(window: BrowserWindow) {
    this.currentWindow = window;
    this.publish();
  }

  getSnapshot() {
    return this.currentSnapshot;
  }

  onSnapshotUpdated(listener: (snapshot: MonitorSnapshot) => void) {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  start() {
    if (this.intervalId) {
      return;
    }

    this.currentSnapshot = {
      ...this.currentSnapshot,
      isMonitoring: true,
    };
    this.publish();

    void this.tick();
    this.intervalId = setInterval(() => {
      void this.tick();
    }, getDesktopConfig().pollIntervalMs);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.currentSnapshot = {
      ...this.currentSnapshot,
      isMonitoring: false,
    };
    void this.syncService.syncDesktopStatus({
      isMonitoring: false,
      watchedRulesCount: getDesktopConfig().rules.length,
      activeWindow: this.currentSnapshot.activeWindow,
      lastSyncAt: this.syncService.getLastSyncAt(),
    });
    this.publish();
  }

  private async tick() {
    const config = getDesktopConfig();
    const [activeWindow, processes] = await Promise.all([
      getActiveWindowSnapshot(),
      getRunningProcesses(),
    ]);
    const detections = evaluateRules({
      rules: config.rules,
      activeWindow,
      processes,
    });

    if (detections.length > 0) {
      const newDetections = this.sessionTracker.pushDetections(detections);
      const firstDetection = newDetections[0];

      if (firstDetection) {
        const notificationTitle = firstDetection.mode === "Abstinence" ? "Abstinence alert" : "Budget warning";
        const notificationBody = `${firstDetection.ruleName} matched ${firstDetection.matchedValue}`;

        showDesktopNotification(notificationTitle, notificationBody);
        await this.syncService.syncAlert({
          title: `${firstDetection.ruleName} triggered ${firstDetection.mode === "Abstinence" ? "a critical alert" : "a warning"}`,
          category: firstDetection.ruleName,
          severity: firstDetection.mode === "Abstinence" ? "Critical" : "High",
          message: notificationBody,
          resolution:
            firstDetection.mode === "Abstinence"
              ? "Review the abstinence rule and reinforce the intervention plan."
              : "Review the budget reminder and decide whether the habit limit needs tuning.",
          source: "desktop-notification",
          deliveryStatus: "sent",
          timestamp: firstDetection.occurredAt,
        });
      }
    } else {
      this.sessionTracker.resetActiveDetections();
    }

    await this.syncService.syncRecentEvents({
      isMonitoring: true,
      watchedRulesCount: config.rules.length,
      activeWindow,
    });

    this.currentSnapshot = {
      isMonitoring: true,
      lastSyncAt: this.syncService.getLastSyncAt(),
      activeWindow,
      watchedRulesCount: config.rules.length,
      recentDetections: this.sessionTracker.getRecentDetections(),
    };

    this.publish();
  }

  private publish() {
    this.currentWindow?.webContents.send(IPC_CHANNELS.desktopStateUpdated, this.currentSnapshot);
    this.listeners.forEach((listener) => listener(this.currentSnapshot));
  }
}

export const monitoringService = new MonitoringService();
