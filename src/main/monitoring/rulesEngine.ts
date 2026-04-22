import type { ActiveWindowInfo, DetectionEvent, HabitRule, ProcessEntry } from "../../shared/types";

function normalizeValue(value: string) {
  return value.trim().toLowerCase();
}

function parseUrlLike(value: string) {
  const normalizedValue = normalizeValue(value);
  if (!normalizedValue) {
    return null;
  }

  try {
    return new URL(normalizedValue.includes("://") ? normalizedValue : `https://${normalizedValue}`);
  } catch {
    return null;
  }
}

function normalizeExecutableName(value: string) {
  return normalizeValue(value)
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.exe$/i, "") ?? "";
}

function isBrowserWindow(activeWindow: ActiveWindowInfo | null) {
  const browserNames = ["chrome", "msedge", "edge", "firefox", "brave", "opera"];
  const applicationName = normalizeValue(activeWindow?.application ?? "");
  const ownerName = normalizeValue(activeWindow?.ownerName ?? "");

  return browserNames.some(
    (browserName) => applicationName.includes(browserName) || ownerName.includes(browserName),
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function titleContainsToken(title: string, token: string) {
  if (!title || !token) {
    return false;
  }

  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(token)}([^a-z0-9]|$)`, "i");
  return pattern.test(title);
}

function getDomainTitleTokens(domain: string) {
  const parsedDomain = parseUrlLike(domain);
  const hostname = normalizeValue(parsedDomain?.hostname ?? domain)
    .replace(/^www\./, "")
    .trim();

  const tokens = hostname
    .split(".")
    .map((part) => normalizeValue(part))
    .filter((part) => part && part !== "www" && part !== "com" && part !== "net" && part !== "org" && part !== "id");

  if (hostname === "x.com") {
    tokens.push("twitter");
  }

  return Array.from(new Set(tokens));
}

function matchesDomain(activeWindow: ActiveWindowInfo | null, domain: string) {
  const normalizedDomain = normalizeValue(domain);
  const normalizedUrl = normalizeValue(activeWindow?.url ?? "");
  const normalizedTitle = normalizeValue(activeWindow?.title ?? "");

  const activeUrl = parseUrlLike(normalizedUrl);
  const ruleUrl = parseUrlLike(normalizedDomain);

  if (activeUrl && ruleUrl) {
    const activeHost = normalizeValue(activeUrl.hostname);
    const ruleHost = normalizeValue(ruleUrl.hostname);
    const activePath = normalizeValue(activeUrl.pathname);
    const rulePath = normalizeValue(ruleUrl.pathname);

    const hostMatches =
      activeHost === ruleHost || activeHost.endsWith(`.${ruleHost}`) || ruleHost.endsWith(`.${activeHost}`);
    const pathMatches = rulePath === "/" || rulePath === "" || activePath === rulePath || activePath.startsWith(`${rulePath}/`);

    if (hostMatches && pathMatches) {
      return true;
    }
  }

  if (normalizedUrl.includes(normalizedDomain) || normalizedTitle.includes(normalizedDomain)) {
    return true;
  }

  if (!normalizedUrl && isBrowserWindow(activeWindow)) {
    return getDomainTitleTokens(domain).some((token) => titleContainsToken(normalizedTitle, token));
  }

  return false;
}

export function evaluateRules({
  rules,
  activeWindow,
  processes,
}: {
  rules: HabitRule[];
  activeWindow: ActiveWindowInfo | null;
  processes: ProcessEntry[];
}): DetectionEvent[] {
  const now = new Date().toISOString();
  const processNames = new Set(processes.map((process) => normalizeExecutableName(process.name)));
  const processPaths = new Set(
    processes
      .map((process) => normalizeExecutableName(process.path ?? ""))
      .filter(Boolean),
  );
  const activeApplication = normalizeExecutableName(activeWindow?.application ?? "");
  const activeOwner = normalizeExecutableName(activeWindow?.ownerName ?? "");
  const detections: DetectionEvent[] = [];

  for (const rule of rules) {
    const matchedDomain = rule.domains.find((domain) => matchesDomain(activeWindow, domain));

    if (matchedDomain) {
      detections.push({
        ruleId: rule.id,
        ruleName: rule.name,
        mode: rule.mode,
        matchedBy: "domain",
        matchedValue: matchedDomain,
        occurredAt: now,
        activeWindow,
      });
      continue;
    }

    const matchedExecutable = rule.executables.find((executable) => {
      const normalizedExecutable = normalizeExecutableName(executable);
      return (
        normalizedExecutable &&
        (processNames.has(normalizedExecutable) ||
          processPaths.has(normalizedExecutable) ||
          activeApplication === normalizedExecutable ||
          activeOwner === normalizedExecutable)
      );
    });

    if (matchedExecutable) {
      detections.push({
        ruleId: rule.id,
        ruleName: rule.name,
        mode: rule.mode,
        matchedBy: "executable",
        matchedValue: matchedExecutable,
        occurredAt: now,
        activeWindow,
      });
    }
  }

  return detections;
}
