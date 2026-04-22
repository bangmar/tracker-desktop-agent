import { activeWindow } from "active-win";

import type { ActiveWindowInfo } from "../../shared/types";

export async function getActiveWindowSnapshot(): Promise<ActiveWindowInfo | null> {
  const currentWindow = await activeWindow();
  if (!currentWindow) {
    return null;
  }

  return {
    title: currentWindow.title,
    application: currentWindow.owner.name,
    ownerName: currentWindow.owner.name,
    url: currentWindow.url ?? undefined,
  };
}
