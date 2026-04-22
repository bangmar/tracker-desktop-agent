import type { DesktopConfig, MonitorSnapshot } from "../shared/types";

const geistRegularUrl = new URL(
	"../../assets/font/Geist-Regular.ttf",
	import.meta.url,
).href;
const geistMediumUrl = new URL(
	"../../assets/font/Geist-Medium.ttf",
	import.meta.url,
).href;
const geistSemiBoldUrl = new URL(
	"../../assets/font/Geist-SemiBold.ttf",
	import.meta.url,
).href;
const geistBoldUrl = new URL(
	"../../assets/font/Geist-Bold.ttf",
	import.meta.url,
).href;
const geistExtraBoldUrl = new URL(
	"../../assets/font/Geist-ExtraBold.ttf",
	import.meta.url,
).href;

const appRoot = document.querySelector<HTMLDivElement>("#app");
if (!appRoot) {
	throw new Error("Renderer root element was not found.");
}
const appElement = appRoot;

let currentConfig = await window.desktopApi.getConfig();
let currentSnapshot = await window.desktopApi.getState();
let loginError: string | null = null;
let syncError: string | null = null;
let isSubmittingLogin = false;
let isTogglingMonitoring = false;
let isSyncingRules = false;
let isSendingTestNotification = false;

async function ensureGeistFontLoaded() {
	const fontEntries = [
		{ url: geistRegularUrl, weight: "400" },
		{ url: geistMediumUrl, weight: "500" },
		{ url: geistSemiBoldUrl, weight: "600" },
		{ url: geistBoldUrl, weight: "700" },
		{ url: geistExtraBoldUrl, weight: "800" },
	];

	await Promise.all(
		fontEntries.map(async ({ url, weight }) => {
			const font = new FontFace("Geist", `url(${url})`, {
				weight,
				style: "normal",
			});
			const loadedFont = await font.load();
			document.fonts.add(loadedFont);
		}),
	);

	document.documentElement.style.setProperty(
		"font-family",
		'"Geist", Arial, sans-serif',
	);
	document.body.style.setProperty("font-family", '"Geist", Arial, sans-serif');
}

async function syncRulesFallback() {
	if (!currentConfig.apiBaseUrl || !currentConfig.syncToken) {
		throw new Error(
			"Desktop belum terhubung ke portal atau token sync belum tersedia.",
		);
	}

	const response = await fetch(
		`${currentConfig.apiBaseUrl}/api/desktop/rules`,
		{
			headers: {
				Authorization: `Bearer ${currentConfig.syncToken}`,
			},
		},
	);
	const data = (await response.json().catch(() => ({}))) as {
		message?: string;
		rules?: DesktopConfig["rules"];
	};

	if (!response.ok) {
		throw new Error(data.message ?? "Failed to refresh rules from web.");
	}

	currentConfig = await window.desktopApi.updateConfig({
		rules: Array.isArray(data.rules) ? data.rules : [],
	});

	return currentConfig;
}

function formatDate(value: string | null) {
	if (!value) {
		return "Not synced yet";
	}

	return new Date(value).toLocaleString();
}

function escapeHtml(value: string) {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function authStatusCopy(config: DesktopConfig) {
	switch (config.authStatus) {
		case "authenticated":
			return {
				title: "Connected to portal",
				description: "Desktop agent sudah terhubung ke akun portal yang sama.",
			};
		case "pending":
			return {
				title: "Waiting for approval",
				description:
					"Selesaikan approval di browser untuk menghubungkan desktop agent.",
			};
		case "rejected":
			return {
				title: "Request denied",
				description:
					"Permintaan login desktop ditolak. Coba login ulang dari desktop app.",
			};
		case "expired":
			return {
				title: "Request expired",
				description:
					"Kode login desktop sudah kedaluwarsa. Buat permintaan login baru.",
			};
		default:
			return {
				title: "Sign in required",
				description:
					"Masuk dengan akun portal agar desktop agent bisa sinkron dan aktif.",
			};
	}
}

function detectionItemsTemplate(snapshot: MonitorSnapshot) {
	const recentDetections = snapshot.recentDetections.slice(0, 5);

	if (recentDetections.length === 0) {
		return `
      <li class="soft-card px-4 py-4">
        <strong class="block text-sm font-semibold text-slate-900">No detections yet</strong>
        <span class="mt-2 block text-sm leading-6 text-slate-500">Aktivitas yang terdeteksi agent akan muncul di sini.</span>
      </li>
    `;
	}

	return recentDetections
		.map(
			(detection) => `
        <li class="soft-card px-4 py-4">
          <div class="flex items-start justify-between gap-4">
            <div>
              <strong class="block text-sm font-semibold text-slate-900">${escapeHtml(detection.ruleName)}</strong>
              <span class="mt-2 inline-flex rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-600">${escapeHtml(detection.mode)}</span>
            </div>
            <span class="text-xs font-medium uppercase tracking-[0.18em] text-slate-400">${escapeHtml(detection.matchedBy)}</span>
          </div>
          <span class="mt-3 block text-sm leading-6 text-slate-600">Matched target: ${escapeHtml(detection.matchedValue)}</span>
          <span class="mt-2 block text-xs font-medium text-slate-400">${escapeHtml(new Date(detection.occurredAt).toLocaleString())}</span>
        </li>
      `,
		)
		.join("");
}

function rulesListTemplate(config: DesktopConfig) {
	if (config.rules.length === 0) {
		return `
      <li class="soft-card px-4 py-4 md:col-span-2">
        <strong class="block text-sm font-semibold text-slate-900">No synced rules yet</strong>
        <span class="mt-2 block text-sm leading-6 text-slate-500">Buat habit aktif di web lalu klik refresh rules di desktop.</span>
      </li>
    `;
	}

	return config.rules
		.map(
			(rule) => `
        <li class="soft-card px-4 py-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <strong class="block text-base font-bold text-slate-900">${escapeHtml(rule.name)}</strong>
              <span class="mt-2 inline-flex rounded-full bg-lime-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-lime-700">${escapeHtml(rule.mode)}</span>
            </div>
            <span class="rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">${rule.domains.length + rule.executables.length} targets</span>
          </div>
          <div class="mt-4 grid gap-3 text-sm text-slate-600">
            <div>
              <p class="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Domains</p>
              <p class="mt-1 leading-6">${escapeHtml(rule.domains.join(", ") || "-")}</p>
            </div>
            <div>
              <p class="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Executables</p>
              <p class="mt-1 leading-6">${escapeHtml(rule.executables.join(", ") || "-")}</p>
            </div>
          </div>
        </li>
      `,
		)
		.join("");
}

function loginScreenTemplate(config: DesktopConfig) {
	const authCopy = authStatusCopy(config);
	const statusTone =
		config.authStatus === "pending"
			? "border-lime-200 bg-lime-50 text-lime-700"
			: config.authStatus === "rejected" || config.authStatus === "expired"
				? "border-rose-200 bg-rose-50 text-rose-700"
				: "border-slate-200 bg-slate-50 text-slate-700";

	return `
    <main class="min-h-screen w-full px-8 py-8 text-slate-900">
      <section class="glass-panel relative overflow-hidden px-8 py-8">
        <div class="absolute inset-y-0 right-0 hidden w-[320px] rounded-l-[36px] bg-[radial-gradient(circle_at_top,rgba(132,204,22,0.18),transparent_28%),radial-gradient(circle_at_top_right,rgba(244,63,94,0.18),transparent_42%),linear-gradient(180deg,#111827_0%,#1f2937_100%)] lg:block"></div>
        <div class="relative grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_280px] lg:items-start">
          <div class="space-y-10">
            <span class="pill-label">Habit Tracker Desktop</span>
            <div class="space-y-3">
              <h1 class="max-w-3xl text-4xl font-extrabold tracking-tight text-slate-950">Connect your desktop agent and keep your habit monitor running in one place.</h1>
              <p class="max-w-2xl text-sm leading-7 text-slate-600">Cukup login lewat portal, selesaikan approval di browser, lalu desktop agent siap dipakai untuk monitoring, sync rules, dan notifikasi habit secara real-time.</p>
            </div>
            <div class="flex flex-wrap gap-3">
              <span class="pill-label">Desktop auth</span>
              <span class="pill-label">Realtime sync</span>
              <span class="pill-label">Tray control</span>
            </div>
             <div class="mt-8 grid gap-4">
            <button id="login-button" class="primary-action text-white w-full" ${isSubmittingLogin ? "disabled" : ""}>${isSubmittingLogin ? "Opening portal..." : "Login with portal"}</button>
          </div>
          </div>
          <aside class=" px-6 py-7 text-white ">
            <div class="absolute right-[-60px] top-[-60px] h-44 w-44 rounded-full border border-rose-300/20"></div>
            <div class="absolute right-[-24px] top-[-24px] h-28 w-28 rounded-full border border-rose-300/20"></div>
            <div class="space-y-6">
              <div class="space-y-2">
                <p class="text-4xl font-black leading-none text-rose-400">Connect</p>
                <p class="text-3xl font-bold leading-none text-white">to stay focused</p>
                <p class="text-sm leading-6 text-slate-300">Lanjutkan auth desktop agar rule monitoring dan notifikasi bisa langsung aktif.</p>
              </div>
              <div class="space-y-4 text-sm text-slate-300">
                <div>
                  <p class="text-xs uppercase tracking-[0.24em] text-slate-500">Auth status</p>
                  <p class="mt-2 text-lg font-semibold text-white">${escapeHtml(config.authStatus)}</p>
                </div>
                <div>
                  <p class="text-xs uppercase tracking-[0.24em] text-slate-500">Portal</p>
                  <p class="mt-2 text-base font-medium text-white">Browser approval flow</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
        
      </section>

    
    </main>
  `;
}

function homeScreenTemplate(snapshot: MonitorSnapshot, config: DesktopConfig) {
	const hasRules = config.rules.length > 0;
	const trackerTitle = !hasRules
		? "No synced habits yet"
		: snapshot.isMonitoring
			? "Agent active"
			: "Agent inactive";
	const trackerDescription = !hasRules
		? "Belum ada habit aktif dari web yang tersinkron ke desktop. Buat atau aktifkan habit di dashboard web terlebih dahulu."
		: snapshot.isMonitoring
			? "Agent sedang memantau window aktif dan process list."
			: "Agent sedang berhenti. Jalankan lagi untuk mulai monitoring.";
	const trackerOrbLabel = !hasRules
		? "NO RULES"
		: snapshot.isMonitoring
			? "ACTIVE"
			: "IDLE";
	const trackerButtonLabel = !hasRules
		? "Waiting for web habits"
		: isTogglingMonitoring
			? "Processing..."
			: snapshot.isMonitoring
				? "Deactivate agent"
				: "Activate agent";
	const activeTitle = escapeHtml(
		snapshot.activeWindow?.title ?? "No active window",
	);
	const activeApp = escapeHtml(
		snapshot.activeWindow?.application ?? "No active app",
	);
	const dockPanelClass =
		"relative overflow-hidden rounded-[30px] bg-[radial-gradient(circle_at_top,rgba(244,63,94,0.22),transparent_30%),linear-gradient(180deg,#18181b_0%,#27272a_100%)] px-5 py-5 text-white shadow-[0_28px_70px_rgba(15,23,42,0.28)]";
	const dockSubtleTextClass = "text-slate-400";
	const dockHeadingAccentClass = "text-rose-400";
	const dockCircleClass = snapshot.isMonitoring
		? "absolute right-[24px] top-[24px] z-20 flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-8 border-lime-300 bg-white text-[28px] text-lime-500 shadow-[0_0_0_10px_rgba(132,204,22,0.18)] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70"
		: "absolute right-[24px] top-[24px] z-20 flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-8 border-rose-500 bg-slate-950 text-[28px] text-white shadow-[0_0_0_10px_rgba(244,63,94,0.08)] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70";
	const dockCircleIcon = snapshot.isMonitoring ? "☀" : "☾";

	return `
    <main class="min-h-screen w-full px-8 py-8 text-slate-900">
      <section class="grid min-h-[calc(100vh-24px)] gap-5 lg:grid-cols-[minmax(0,1.15fr)_420px] xl:grid-cols-[minmax(0,1.2fr)_480px]">
        <div class="glass-panel flex min-h-0 flex-col overflow-hidden px-5 py-5 lg:px-6">
          <div class="min-h-0 flex-1 overflow-y-auto pr-1">
            <section class="space-y-4 pb-6">
              <div>
                <h2 class="text-[32px] font-extrabold tracking-tight text-slate-950">Watching Agent</h2>
                <p class="mt-1 text-sm text-slate-500">Ringkasan cepat untuk memantau target aktif dan aktivitas agent saat ini.</p>
              </div>

              <div class="grid gap-4 xl:grid-cols-1">
                <article class="rounded-[26px] border border-slate-200 bg-slate-50 px-5 py-5">
                  <div class="flex items-start justify-between gap-4">
                    <div class="space-y-3">
                      <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-sm font-bold text-white">W</div>
                      <div>
                        <h3 class="text-lg font-bold text-slate-950">${activeApp}</h3>
                        <p class="mt-1 text-sm text-slate-500">Foreground app yang sedang aktif sekarang.</p>
                      </div>
                    </div>
                    <span class="rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-rose-600">Live</span>
                  </div>
                </article>
              </div>
            </section>

            <section class="space-y-4">
              <div>
                <h2 class="text-[30px] font-extrabold tracking-tight text-slate-950">Locations</h2>
                <p class="mt-1 text-sm text-slate-500">Konten app Anda disusun ulang agar terasa seperti layout referensi, tetapi tetap memakai data tracker kita.</p>
              </div>

              <div class="space-y-3">
                <article class="relative overflow-hidden rounded-[26px] bg-[radial-gradient(circle_at_top,rgba(244,63,94,0.16),transparent_28%),linear-gradient(180deg,#18181b_0%,#27272a_100%)] px-5 py-5 text-white">
                  <div class="absolute right-[-60px] top-[-60px] h-44 w-44 rounded-full border border-rose-300/12"></div>
                  <div class="relative">
                    <p class="text-base font-bold text-white">Active window</p>
                    <p class="mt-2 text-sm leading-6 text-slate-300">${activeTitle}</p>
                  </div>
                </article>
                <article class="rounded-[26px] border border-slate-200 bg-white px-5 py-4 shadow-sm">
                  <div>
                    <p class="text-base font-bold text-slate-950">Recent detections</p>
                    <ul class="mt-3 grid list-none gap-3 p-0">${detectionItemsTemplate(snapshot)}</ul>
                  </div>
                </article>
                <article class="rounded-[26px] border border-slate-200 bg-white px-5 py-4 shadow-sm">
                  <div class="flex items-start justify-between gap-4">
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-3">
                        <p class="text-base font-bold text-slate-950">Synced rules</p>
                        <button id="sync-rules-button" class="text-sm font-medium text-lime-600">Refresh rules</button>
                      </div>
                      ${syncError ? `<div class="mt-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">${escapeHtml(syncError)}</div>` : ""}
                      <ul class="mt-3 grid list-none gap-3 p-0">${rulesListTemplate(config)}</ul>
                    </div>
                    <span class="text-xl text-slate-300">☆</span>
                  </div>
                </article>
              </div>
            </section>

            <section class="space-y-4 pt-6">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <h2 class="text-[30px] font-extrabold tracking-tight text-slate-950">Recently used</h2>
                  <p class="mt-1 text-sm text-slate-500">Informasi cepat yang paling sering Anda pakai saat memonitor app.</p>
                </div>
                <span class="text-sm font-medium text-slate-400">Clear list</span>
              </div>

              <div class="grid gap-4 md:grid-cols-3">
                <article class="rounded-[24px] px-2 py-2">
                  <div class="space-y-2">
                    <p class="text-sm font-bold text-slate-950">Connected account</p>
                    <p class="text-sm text-slate-600">${escapeHtml(config.authEmail ?? "Unknown")}</p>
                  </div>
                </article>
                <article class="rounded-[24px] px-2 py-2">
                  <div class="space-y-2">
                    <p class="text-sm font-bold text-slate-950">Last sync</p>
                    <p class="text-sm text-slate-600">${escapeHtml(formatDate(snapshot.lastSyncAt))}</p>
                  </div>
                </article>
                <article class="rounded-[24px] px-2 py-2">
                  <div class="space-y-2">
                    <p class="text-sm font-bold text-slate-950">Watched rules</p>
                    <p class="text-sm text-slate-600">${config.rules.length} active rules</p>
                  </div>
                </article>
              </div>
            </section>
          </div>
        </div>

        <aside class="${dockPanelClass}">
          <div class="absolute right-[-72px] top-[-60px] h-52 w-52 rounded-full border border-rose-300/14"></div>
          <div class="absolute right-[-18px] top-[-18px] h-28 w-28 rounded-full border border-rose-300/20"></div>
          <button id="toggle-monitoring" class="${dockCircleClass}" ${isTogglingMonitoring ? "disabled" : ""}>${dockCircleIcon}</button>
          <div class="relative flex h-full min-h-[760px] flex-col">
            <div class="space-y-5">
              <div>
                ${
									snapshot.isMonitoring
										? '<p class="text-[22px] leading-tight font-black text-rose-400">Agent</p><p class="text-[22px] leading-tight font-black text-white">is keeping you safe</p>'
										: `<p class="text-[22px] leading-tight font-black ${dockHeadingAccentClass}">Connect</p><p class="text-[22px] leading-tight font-black text-white">to stay safe</p>`
								}
              </div>
              <div class="grid gap-4 text-sm">
                <div>
                  <p class="font-semibold text-white break-all">${escapeHtml(config.authEmail ?? "Unknown")}</p>
                  <p class="mt-1 ${dockSubtleTextClass}">Connected account</p>
                </div>
                <div>
                  <p class="font-semibold text-white">${config.rules.length}</p>
                  <p class="mt-1 ${dockSubtleTextClass}">Active rules</p>
                </div>
              </div>
              <div>
                <p class="text-base font-bold text-white">${trackerTitle}</p>
                <p class="mt-2 text-sm leading-6 ${dockSubtleTextClass}">${trackerDescription}</p>
              </div>
              <div>
                <p class="text-base font-bold text-white">Focused target</p>
                <p class="mt-2 text-sm leading-6 ${dockSubtleTextClass}">${activeTitle}</p>
              </div>
            </div>

            <div class="mt-auto rounded-[22px] bg-white/8 p-3 backdrop-blur-sm">
              <div class="space-y-3">
                <button id="test-notification-button" class="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-slate-950 bg-slate-950 px-5 text-sm font-semibold text-white shadow-[0_14px_30px_rgba(15,23,42,0.24)] transition hover:-translate-y-0.5 hover:bg-slate-800 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70" ${isSendingTestNotification ? "disabled" : ""}>${isSendingTestNotification ? "Sending test notification..." : "Test notification"}</button>
                <button id="logout-button" class="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-rose-300 bg-rose-500 px-5 text-sm font-semibold text-white shadow-[0_14px_30px_rgba(244,63,94,0.24)] transition hover:-translate-y-0.5 hover:border-rose-400 hover:bg-rose-400 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70">Logout</button>
              </div>
            </div>
          </div>
        </aside>
      </section>
    </main>
  `;
}

function bindLoginEvents() {
	document
		.querySelector<HTMLButtonElement>("#login-button")
		?.addEventListener("click", async () => {
			loginError = null;
			isSubmittingLogin = true;
			currentConfig = await window.desktopApi.updateConfig({
				authStatus: "pending",
			});
			render();

			try {
				await window.desktopApi.openLogin();
			} catch (error) {
				currentConfig = await window.desktopApi.updateConfig({
					authStatus: "unauthenticated",
				});
				loginError =
					error instanceof Error
						? error.message
						: "Failed to open portal login.";
			} finally {
				isSubmittingLogin = false;
				render();
			}
		});
}

function bindHomeEvents() {
	document
		.querySelector<HTMLButtonElement>("#toggle-monitoring")
		?.addEventListener("click", async () => {
			isTogglingMonitoring = true;
			render();

			try {
				currentSnapshot = currentSnapshot.isMonitoring
					? await window.desktopApi.stopMonitoring()
					: await window.desktopApi.startMonitoring();
			} finally {
				isTogglingMonitoring = false;
				render();
			}
		});

	document
		.querySelector<HTMLButtonElement>("#sync-rules-button")
		?.addEventListener("click", async () => {
			syncError = null;
			isSyncingRules = true;
			render();

			try {
				try {
					if (typeof window.desktopApi.syncRules === "function") {
						currentConfig = await window.desktopApi.syncRules();
					} else {
						currentConfig = await syncRulesFallback();
					}
				} catch (error) {
					if (
						error instanceof Error &&
						error.message.includes("No handler registered")
					) {
						currentConfig = await syncRulesFallback();
					} else {
						throw error;
					}
				}
			} catch (error) {
				syncError =
					error instanceof Error
						? error.message
						: "Failed to refresh rules from web.";
			} finally {
				isSyncingRules = false;
				render();
			}
		});

	document
		.querySelector<HTMLButtonElement>("#test-notification-button")
		?.addEventListener("click", async () => {
			isSendingTestNotification = true;
			render();

			try {
				await window.desktopApi.testNotification?.();
			} finally {
				isSendingTestNotification = false;
				render();
			}
		});

	document
		.querySelector<HTMLButtonElement>("#logout-button")
		?.addEventListener("click", async () => {
			if (currentSnapshot.isMonitoring) {
				currentSnapshot = await window.desktopApi.stopMonitoring();
			}

			await window.desktopApi.logout();
		});
}

function render() {
	appElement.innerHTML =
		currentConfig.authStatus === "authenticated"
			? homeScreenTemplate(currentSnapshot, currentConfig)
			: loginScreenTemplate(currentConfig);

	if (currentConfig.authStatus === "authenticated") {
		bindHomeEvents();
		return;
	}

	bindLoginEvents();
}

await ensureGeistFontLoaded();
render();

window.desktopApi.onStateUpdated((snapshot) => {
	currentSnapshot = snapshot;
	render();
});

window.desktopApi.onConfigUpdated((config) => {
	currentConfig = config;

	if (config.authStatus !== "authenticated") {
		isTogglingMonitoring = false;
		isSyncingRules = false;
		isSendingTestNotification = false;
		syncError = null;
	}

	if (config.authStatus === "authenticated") {
		loginError = null;
	}

	render();
});
