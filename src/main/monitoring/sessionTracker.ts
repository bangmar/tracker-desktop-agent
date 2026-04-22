import type { DetectionEvent } from "../../shared/types";

function getFingerprint(detection: DetectionEvent) {
  return `${detection.ruleId}:${detection.matchedBy}:${detection.matchedValue}`;
}

export class SessionTracker {
  private recentDetections: DetectionEvent[] = [];
  private activeFingerprints = new Set<string>();

  pushDetections(detections: DetectionEvent[]) {
    const nextFingerprints = new Set(detections.map(getFingerprint));
    const newDetections: DetectionEvent[] = [];

    for (const detection of detections) {
      const fingerprint = getFingerprint(detection);
      if (this.activeFingerprints.has(fingerprint)) {
        continue;
      }

      this.recentDetections.unshift(detection);
      newDetections.push(detection);
    }

    this.activeFingerprints = nextFingerprints;
    this.recentDetections = this.recentDetections.slice(0, 20);
    return newDetections;
  }

  resetActiveDetections() {
    this.activeFingerprints.clear();
  }

  getRecentDetections() {
    return [...this.recentDetections];
  }
}
