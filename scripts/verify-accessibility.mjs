import { getContentRoutes } from "./route-data.mjs";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

// axe covers machine-checkable WCAG 2.0/2.1/2.2 A and AA rules only. It does not
// prove screen-reader usability, reading order, meaningful alt text, zoom/reflow
// at 400%, or cognitive clarity — those stay in the manual checklist.
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// Purely decorative text (WCAG 1.4.3 exempts it) is marked explicitly in the markup.
const AXE_EXCLUDE = [["[data-a11y-decorative]"]];
const AXE_ROUTES = ["/", ...getContentRoutes(), "/does-not-exist"];

const root = process.cwd();
const distDir = join(root, "dist");
const port = Number(process.env.PORT ?? 4179);
const baseUrl = `http://127.0.0.1:${port}`;

const mimeTypes = new Map([
	[".html", "text/html; charset=utf-8"],
	[".js", "text/javascript; charset=utf-8"],
	[".css", "text/css; charset=utf-8"],
	[".svg", "image/svg+xml"],
	[".png", "image/png"],
	[".jpg", "image/jpeg"],
	[".jpeg", "image/jpeg"],
	[".webp", "image/webp"],
	[".mov", "video/quicktime"],
	[".pdf", "application/pdf"],
]);

function assert(condition, message) {
	if (!condition) {
		throw new Error(message);
	}
}

function serveDist() {
	assert(existsSync(distDir), "dist/ does not exist. Run npm run build first.");

	const server = createServer((request, response) => {
		const rawUrl = new URL(request.url ?? "/", baseUrl);
		const pathname = decodeURIComponent(rawUrl.pathname);
		let filePath = normalize(join(distDir, pathname));

		if (!filePath.startsWith(distDir)) {
			response.writeHead(403);
			response.end("Forbidden");
			return;
		}

		if (!existsSync(filePath) || !statSync(filePath).isFile()) {
			filePath = join(distDir, "index.html");
		}

		const ext = extname(filePath);
		response.writeHead(200, {
			"Content-Type": mimeTypes.get(ext) ?? "application/octet-stream",
		});
		response.end(readFileSync(filePath));
	});

	return new Promise((resolve) => {
		server.listen(port, "127.0.0.1", () => resolve(server));
	});
}

async function assertNoHorizontalOverflow(page, route) {
	await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
	const sizes = await page.evaluate(() => ({
		innerWidth: window.innerWidth,
		scrollWidth: document.documentElement.scrollWidth,
		bodyScrollWidth: document.body.scrollWidth,
	}));
	assert(
		Math.max(sizes.scrollWidth, sizes.bodyScrollWidth) <= sizes.innerWidth + 1,
		`${route} overflows horizontally at ${sizes.innerWidth}px.`,
	);
}

async function scrollThrough(page) {
	// Trigger scroll-linked reveals so axe sees content in its settled state.
	await page.evaluate(async () => {
		for (let y = 0; y < document.body.scrollHeight; y += 400) {
			window.scrollTo(0, y);
			await new Promise((resolve) => setTimeout(resolve, 40));
		}
		window.scrollTo(0, 0);
	});
	await page.waitForTimeout(300);
}

// WCAG 2.5.5-style 44px targets on phones. Links inside running text are exempt
// (WCAG 2.5.8 inline exception): their block holds other text besides the link.
async function smallTargets(page, route) {
	await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
	await scrollThrough(page);
	return page.evaluate((routeName) => {
		const MIN = 44;
		const found = [];
		for (const el of document.querySelectorAll("a[href], button, summary, [role='button'], input, select, textarea")) {
			const style = getComputedStyle(el);
			if (style.visibility === "hidden" || style.display === "none" || el.closest("[inert], [aria-hidden='true']")) continue;
			const rect = el.getBoundingClientRect();
			if (rect.width === 0 && rect.height === 0) continue;
			if (el.matches(".sr-only, .sr-only *") || (rect.width <= 1 && rect.height <= 1)) continue;
			if (style.display === "inline" && el.tagName === "A") {
				const block = el.parentElement?.closest("p, li, dd, td, figcaption, blockquote");
				const own = (el.textContent ?? "").trim().length;
				const blockText = (block?.textContent ?? "").trim().length;
				if (block && blockText > own + 2) continue;
			}
			if (rect.width < MIN - 0.5 || rect.height < MIN - 0.5) {
				const label = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
				found.push(`${routeName} "${label}" ${Math.round(rect.width)}x${Math.round(rect.height)}`);
			}
		}
		return found;
	}, route);
}

async function runAxe(page, route) {
	await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
	await scrollThrough(page);
	await page.addScriptTag({ content: axeSource });
	const violations = await page.evaluate(
		async ({ tags, exclude }) => {
			const result = await window.axe.run(
				{ exclude },
				{ runOnly: { type: "tag", values: tags } },
			);
			return result.violations.map((violation) => ({
				id: violation.id,
				impact: violation.impact,
				targets: violation.nodes.slice(0, 5).map((node) => node.target.join(" ")),
			}));
		},
		{ tags: AXE_TAGS, exclude: AXE_EXCLUDE },
	);
	return violations.map(
		(violation) =>
			`${route} [${violation.impact}] ${violation.id}: ${violation.targets.join(", ")}`,
	);
}

// R1/R9/D13/D16: one Pause motion switch stops CSS and framer animations, rAF loops
// and scroll-linked styles at once, survives a reload, and works without storage.
async function assertPauseMotion(browser) {
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const page = await context.newPage();
	await page.addInitScript(() => {
		window.__rafCalls = 0;
		const raf = window.requestAnimationFrame.bind(window);
		window.requestAnimationFrame = (callback) => {
			window.__rafCalls += 1;
			return raf(callback);
		};
	});
	await page.goto(baseUrl, { waitUntil: "networkidle" });
	await page.waitForTimeout(800);
	const toggle = page.locator("nav [data-motion-toggle]");
	assert((await toggle.getAttribute("aria-pressed")) === "false", "Pause motion should start off.");
	const before = await page.evaluate(() => window.__rafCalls);
	await page.waitForTimeout(500);
	assert((await page.evaluate(() => window.__rafCalls)) > before, "Motion should be running before Pause.");

	await toggle.click();
	await page.waitForTimeout(400);
	const paused = await page.evaluate(async () => {
		const start = window.__rafCalls;
		await new Promise((resolve) => setTimeout(resolve, 1000));
		const running = document.getAnimations().filter((animation) => {
			const timing = animation.effect?.getComputedTiming();
			return animation.playState === "running" && timing && (timing.iterations === Infinity || timing.duration > 10);
		});
		return {
			attr: document.documentElement.dataset.motion,
			rafCalls: window.__rafCalls - start,
			running: running.map((animation) => animation.animationName ?? animation.id ?? "animation").slice(0, 5),
		};
	});
	assert(paused.attr === "reduce", "Pause motion should mark the document as reduced.");
	assert(paused.running.length === 0, `Pause left animations running: ${paused.running.join(", ")}`);
	assert(paused.rafCalls <= 2, `Pause left animation-frame loops running (${paused.rafCalls} frames in 1s).`);

	const line = page.locator("[data-scroll-linked]");
	await line.scrollIntoViewIfNeeded();
	const lineBefore = await line.evaluate((el) => getComputedStyle(el).transform);
	await page.mouse.wheel(0, 700);
	await page.waitForTimeout(400);
	assert(lineBefore === (await line.evaluate((el) => getComputedStyle(el).transform)), "Scroll-linked styles should stop while paused.");

	await page.reload({ waitUntil: "networkidle" });
	assert((await page.evaluate(() => document.documentElement.dataset.motion)) === "reduce", "Pause should survive a reload.");
	assert((await page.locator("nav [data-motion-toggle]").getAttribute("aria-pressed")) === "true", "Toggle should show paused after reload.");
	await page.locator("footer [data-motion-toggle]").click();
	assert((await page.evaluate(() => document.documentElement.dataset.motion)) === undefined, "The footer toggle should resume motion.");
	await context.close();

	const blocked = await browser.newContext({ viewport: { width: 390, height: 844 } });
	const blockedPage = await blocked.newPage();
	const errors = [];
	blockedPage.on("pageerror", (error) => errors.push(error.message));
	await blockedPage.addInitScript(() => {
		Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
	});
	await blockedPage.goto(baseUrl, { waitUntil: "networkidle" });
	await blockedPage.locator("nav [data-motion-toggle]").click();
	assert((await blockedPage.evaluate(() => document.documentElement.dataset.motion)) === "reduce", "Pause should work with storage blocked.");
	assert(errors.length === 0, `Blocked storage crashed the page: ${errors.join("; ")}`);
	await blocked.close();
}

async function main() {
	const server = await serveDist();
	const browser = await chromium.launch({ headless: true });

	try {
		const desktop = await browser.newPage({
			viewport: { width: 1440, height: 1000 },
			deviceScaleFactor: 1,
		});

		await desktop.goto(baseUrl, { waitUntil: "networkidle" });
		await desktop.keyboard.press("Tab");
		const firstFocusText = await desktop.evaluate(() => document.activeElement?.textContent?.trim());
		assert(firstFocusText === "Skip to content", "Skip link should be the first keyboard target.");

		await desktop.keyboard.press("Enter");
		const activeId = await desktop.evaluate(() => document.activeElement?.id);
		assert(activeId === "main-content", "Skip link should move focus to main content.");

		await desktop.goto(baseUrl, { waitUntil: "networkidle" });
		await desktop.locator('a[href="/projects/sano"]:visible').first().click();
		await desktop.waitForFunction(() => document.activeElement?.matches("[data-route-heading]"));
		const focusedHeading = await desktop.evaluate(() => document.activeElement?.textContent?.trim());
		assert(focusedHeading === "Sano", "Route change should focus the Sano page heading.");

		const reduced = await browser.newPage({
			viewport: { width: 1280, height: 900 },
			deviceScaleFactor: 1,
			reducedMotion: "reduce",
		});
		await reduced.goto(baseUrl, { waitUntil: "networkidle" });
		const reducedMotionState = await reduced.evaluate(() => {
			const nebula = document.querySelector(".landing__scroll-cue");
			const marquee = document.querySelector(".closing-marquee > div");
			return {
				matches: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
				nebulaAnimation: nebula ? getComputedStyle(nebula).animationName : "",
				marqueeAnimation: marquee ? getComputedStyle(marquee).animationName : "missing",
			};
		});
		assert(reducedMotionState.matches, "Reduced-motion media query should be emulated.");
		assert(
			reducedMotionState.nebulaAnimation === "none",
			"The intro scroll cue should stop bobbing for reduced motion.",
		);
		assert(
			reducedMotionState.marqueeAnimation === "none",
			"Marquee animation should be disabled for reduced motion.",
		);

		// The shooting star never starts for reduced motion (its pass would begin ~1.2s after load).
		await reduced.waitForTimeout(2000);
		const reducedMeteor = await reduced.evaluate(() => document.querySelector("canvas[data-sky]")?.dataset.meteor ?? "none");
		assert(reducedMeteor === "none", `The shooting star should not run for reduced motion (state: ${reducedMeteor}).`);

		// With motion allowed it makes one pass, then never again in the same session.
		const meteorPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
		await meteorPage.goto(baseUrl, { waitUntil: "networkidle" });
		await meteorPage.waitForFunction(() => document.querySelector("canvas[data-sky]")?.dataset.meteor === "done", null, { timeout: 8000 });
		await meteorPage.reload({ waitUntil: "networkidle" });
		await meteorPage.waitForTimeout(2500);
		const secondVisit = await meteorPage.evaluate(() => document.querySelector("canvas[data-sky]")?.dataset.meteor ?? "none");
		assert(secondVisit === "none", `The shooting star should play once per session (second visit state: ${secondVisit}).`);
		await meteorPage.close();

		await assertPauseMotion(browser);

		const forcedColors = await browser.newPage({
			viewport: { width: 1280, height: 900 },
			forcedColors: "active",
		});
		await forcedColors.goto(`${baseUrl}/projects`, { waitUntil: "networkidle" });
		await forcedColors.keyboard.press("Tab");
		const forcedColorState = await forcedColors.evaluate(() => ({
			matches: window.matchMedia("(forced-colors: active)").matches,
			activeTag: document.activeElement?.tagName,
		}));
		assert(forcedColorState.matches, "Forced-colors media query should be emulated.");
		assert(forcedColorState.activeTag !== "BODY", "Keyboard focus should remain visible in forced colors.");

		const mobile = await browser.newPage({
			viewport: { width: 320, height: 900 },
			deviceScaleFactor: 2,
		});
		await assertNoHorizontalOverflow(mobile, "/");
		await assertNoHorizontalOverflow(mobile, "/projects/sano");
		await assertNoHorizontalOverflow(mobile, "/projects/tripcanvas");

		const landscape = await browser.newPage({ viewport: { width: 844, height: 390 }, reducedMotion: "reduce" });
		for (const route of ["/", "/projects", "/projects/sano", "/blog"]) await assertNoHorizontalOverflow(landscape, route);
		await landscape.close();
		const bigText = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
		await bigText.addInitScript(() => {
			document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("font-size", "200%", "important"));
		});
		for (const route of ["/", "/projects", "/projects/sano", "/blog"]) await assertNoHorizontalOverflow(bigText, route);
		await bigText.close();

		for (const route of getContentRoutes()) {
			await desktop.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
			const headingCount = await desktop.locator("[data-route-heading]").count();
			assert(headingCount > 0, `${route} should expose a route heading for focus management.`);
		}

		// Experience entries must stay readable after scrolling past them.
		await desktop.goto(baseUrl, { waitUntil: "networkidle" });
		await scrollThrough(desktop);
		await desktop.waitForTimeout(1200);
		const hiddenEntries = await desktop.evaluate(() =>
			[...document.querySelectorAll("h3")]
				.filter((heading) => !heading.closest("#work"))
				.filter((heading) => /POPSUGAR|Pursuit|Van Alen|Elite Global/.test(heading.textContent ?? ""))
				.filter((heading) => {
					let node = heading;
					while (node) {
						if (Number(getComputedStyle(node).opacity) < 0.5) return true;
						node = node.parentElement;
					}
					return false;
				}).length,
		);
		assert(hiddenEntries === 0, "Experience entries fade back out after leaving the viewport.");

		// Scroll past every project card, then confirm none has faded back out.
		await desktop.evaluate(() => document.getElementById("contact")?.scrollIntoView());
		await desktop.waitForTimeout(600);
		const hiddenProjects = await desktop.evaluate(() =>
			[...document.querySelectorAll("#work article")].filter((article) => {
				let node = article;
				while (node) {
					if (Number(getComputedStyle(node).opacity) < 0.5) return true;
					node = node.parentElement;
				}
				return false;
			}).length,
		);
		assert(hiddenProjects === 0, "Selected work cards fade back out after scrolling past them.");

		// Primary navigation keeps Work, Resume and Contact on phones (About joins from 640px).
		const phoneNav = await browser.newPage({ viewport: { width: 390, height: 844 } });
		await phoneNav.goto(baseUrl, { waitUntil: "networkidle" });
		await phoneNav.evaluate(() => window.scrollTo(0, window.innerHeight));
		await phoneNav.waitForTimeout(800);
		for (const name of ["Work", "Resume", "Contact"]) {
			const visible = await phoneNav.locator("nav").getByText(name, { exact: true }).first().isVisible();
			assert(visible, `Mobile navigation should show ${name}.`);
		}

		const phoneTargets = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
		const undersized = [];
		for (const route of ["/", ...getContentRoutes(), "/does-not-exist"]) {
			undersized.push(...(await smallTargets(phoneTargets, route)));
		}
		await phoneTargets.close();
		assert(undersized.length === 0, `Tap targets under 44px at 390px:\n${undersized.join("\n")}`);

		const axeViolations = [];
		for (const viewport of [
			{ width: 1440, height: 900 },
			{ width: 390, height: 844 },
		]) {
			const axePage = await browser.newPage({ viewport, reducedMotion: "reduce" });
			for (const route of AXE_ROUTES) {
				const found = await runAxe(axePage, route);
				axeViolations.push(...found.map((line) => `${viewport.width}px ${line}`));
			}
			await axePage.close();
		}
		assert(
			axeViolations.length === 0,
			`axe found WCAG A/AA violations:\n${axeViolations.join("\n")}`,
		);

		console.log("Accessibility and motion verification passed (including axe on desktop and mobile).");
	} finally {
		await browser.close();
		await new Promise((resolve) => server.close(resolve));
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
