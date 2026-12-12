import { ProjectStatusPill } from "../ProjectStatusPill";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RECEIPTS } from "../../data/proofs";
import { getStarSystems, starCss, type MapLink } from "../../data/starSystems";
import type { StarMap } from "./StarMap";
import { getSmoothScroll } from "../../lib/smoothScroll";
import { getReducedMotion, subscribe } from "../../lib/motionPreference";
import "./space-hero.css";

function PanelLink({ link, onNavigate }: { link: MapLink; onNavigate?: () => void }) {
	const className = "text-link";
	if (link.to) {
		return (
			<Link to={link.to} className={className}>
				{link.label} <span aria-hidden="true">→</span>
			</Link>
		);
	}
	const external = Boolean(link.href?.startsWith("http"));
	return (
		<a
			href={link.href}
			className={className}
			onClick={onNavigate}
			{...(external ? { target: "_blank", rel: "noreferrer" } : {})}
		>
			{link.label}
		</a>
	);
}

function PanelReceipt({ receipt }: { receipt: (typeof RECEIPTS)[number] }) {
	const [open, setOpen] = useState(false);
	const slipId = `receipt-${receipt.id}`;

	return (
		<div className="panel-receipt">
			<div className="panel-receipt__row">
				<span>{receipt.claim}</span>
				<button
					type="button"
					className="receipt-btn"
					aria-expanded={open}
					aria-controls={slipId}
					onClick={() => setOpen(!open)}
				>
					{open ? "Close receipt" : "Receipt"}
				</button>
			</div>
			<div id={slipId} className="receipt-slip" hidden={!open}>
				<dl>
					{receipt.rows.map(({ label, value }) => (
						<div key={label} className="receipt-slip__row">
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					))}
				</dl>
				<p className="receipt-slip__method">{receipt.method}</p>
				<p className="receipt-slip__scope">{receipt.scope}</p>
				<div className="receipt-slip__foot">
					<span className="receipt-slip__stamp">✓ Published evidence</span>
					<Link to={`/projects/${receipt.slug}`} className="receipt-slip__link">
						Full evidence in the {receipt.project} case study →
					</Link>
				</div>
			</div>
		</div>
	);
}

type Mode = "loading" | "webgl" | "static";
const listPreferenceKey = "portfolio-star-map-list";

function prefersList() {
	try {
		return localStorage.getItem(listPreferenceKey) === "true";
	} catch {
		return false;
	}
}

function rememberList(enabled: boolean) {
	try {
		if (enabled) localStorage.setItem(listPreferenceKey, "true");
		else localStorage.removeItem(listPreferenceKey);
	} catch {
		// The current choice still applies if storage is unavailable.
	}
}

const PHONE_QUERY = "(max-width: 1023px)";

function usePhoneSheet() {
	const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches);
	useEffect(() => {
		const query = window.matchMedia(PHONE_QUERY);
		const update = () => setPhone(query.matches);
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, []);
	return phone;
}

const FOCUSABLE = 'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Make everything outside `keep` inert; returns a function that undoes it. */
function inertOutside(keep: HTMLElement) {
	const changed: Element[] = [];
	let node: HTMLElement | null = keep;
	while (node && node !== document.body) {
		const parent: HTMLElement | null = node.parentElement;
		if (!parent) break;
		for (const sibling of Array.from(parent.children)) {
			if (sibling === node || sibling.hasAttribute("inert") || sibling.tagName === "SCRIPT") continue;
			sibling.setAttribute("inert", "");
			changed.push(sibling);
		}
		node = parent;
	}
	return () => changed.forEach((el) => el.removeAttribute("inert"));
}


export default function StarMapSection() {
	const systems = useMemo(() => getStarSystems(), []);
	const mapRef = useRef<HTMLDivElement>(null);
	const sectionRef = useRef<HTMLElement>(null);
	const labelRefs = useRef(new Map<string, HTMLElement>());
	const engineRef = useRef<StarMap | null>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const leaderRef = useRef<SVGLineElement>(null);
	const returnFocusRef = useRef<HTMLElement | null>(null);
	const [preferredList, setPreferredList] = useState(prefersList);
	const [scene, setScene] = useState<"loading" | "slow" | "ready" | "unavailable">("loading");
	const [engaged, setEngaged] = useState(false);
	const [tabStop, setTabStop] = useState(systems[0]?.slug);
	const [crowded, setCrowded] = useState(false);
	const mode: Mode = preferredList || engaged || crowded || scene === "slow" || scene === "unavailable"
		? "static"
		: scene === "ready" ? "webgl" : "loading";
	const [hovered, setHovered] = useState<string | null>(null);
	const [selected, setSelected] = useState<string | null>(null);
	const phone = usePhoneSheet();
	const swipeRef = useRef<{ y: number; armed: boolean } | null>(null);

	const select = useCallback((slug: string | null) => {
		if (slug) returnFocusRef.current = labelRefs.current.get(slug) ?? null;
		setSelected(slug);
		engineRef.current?.focus(slug);
	}, []);

	// Boot the 3D scene after first paint; fall back to a flat map without WebGL.
	useEffect(() => {
		const container = mapRef.current;
		if (!container) return;
		let disposed = false;
		let engine: StarMap | null = null;
		const override = new URLSearchParams(window.location.search).get("starmapTimeout");
		const milliseconds = override === null ? NaN : Number(override);
		const timeout = window.setTimeout(() => setScene("slow"), Number.isFinite(milliseconds) && milliseconds >= 0 ? milliseconds : 4000);
		const loseContext = () => {
			engine?.dispose();
			engine = null;
			engineRef.current = null;
			setScene("unavailable");
		};
		const boot = async () => {
			try {
				const mod = await import("./StarMap");
				if (disposed) return;
				if (!mod.webglAvailable()) {
					setScene("unavailable");
					return;
				}
				engine = new mod.StarMap({
					container,
					labels: labelRefs.current,
					reducedMotion: getReducedMotion(),
					systems: systems.map((p) => ({
						slug: p.slug,
						color: p.color,
						moons: p.metrics.length || 1,
						emphasis: p.slug === "sano",
					})),
					onHover: setHovered,
					onSelect: select,
					onContextLost: loseContext,
					onCrowding: setCrowded,
					caption: { get: () => panelRef.current, leader: () => leaderRef.current },
				});
				engineRef.current = engine;
				setScene("ready");
			} catch {
				if (!disposed) loseContext();
			} finally {
				window.clearTimeout(timeout);
			}
		};
		const bootTimer = window.setTimeout(() => void boot(), 0);
		return () => {
			disposed = true;
			window.clearTimeout(bootTimer);
			window.clearTimeout(timeout);
			engine?.dispose();
			engineRef.current = null;
		};
	}, [systems, select]);

	// Scrolling past the section tilts the galaxy away.
	useEffect(() => {
		const onScroll = () => {
			const el = sectionRef.current;
			if (!el) return;
			// Leaving the map closes an open system, so the phone sheet never follows you down the page.
			const rect = el.getBoundingClientRect();
			const focusInPanel = Boolean(panelRef.current?.contains(document.activeElement));
			if (!focusInPanel && (rect.bottom < window.innerHeight * 0.25 || rect.top > window.innerHeight * 0.75)) setSelected((cur) => {
				if (cur) engineRef.current?.focus(null);
				return null;
			});
			if (!engineRef.current) return;
			engineRef.current.setScroll((window.scrollY - el.offsetTop) / Math.max(el.offsetHeight, 1));
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	// Pause motion reaches the running scene without a reload.
	useEffect(() => subscribe((reduced) => engineRef.current?.setReducedMotion(reduced)), []);

	useEffect(() => {
		engineRef.current?.setHighlight(hovered);
	}, [hovered]);

	// The panel takes focus when it opens and gives it back when it closes.
	useEffect(() => {
		if (selected) {
			panelRef.current?.focus();
			const onKey = (e: KeyboardEvent) => {
				if (e.key === "Escape") {
					returnFocusRef.current?.focus({ preventScroll: true });
					select(null);
				}
			};
			window.addEventListener("keydown", onKey);
			return () => window.removeEventListener("keydown", onKey);
		}
	}, [selected, select]);

	const active = selected ? systems.find((p) => p.slug === selected) : undefined;
	const modal = Boolean(active) && phone;

	// On phones the panel is a modal sheet: the page behind it is inert and does not scroll.
	useEffect(() => {
		const panel = panelRef.current;
		if (!modal || !panel) return;
		const restoreInert = inertOutside(panel);
		const lenis = getSmoothScroll();
		lenis?.stop();
		const root = document.documentElement;
		const previous = { root: root.style.overflow, body: document.body.style.overflow };
		root.style.overflow = "hidden";
		document.body.style.overflow = "hidden";
		return () => {
			restoreInert();
			root.style.overflow = previous.root;
			document.body.style.overflow = previous.body;
			lenis?.start();
		};
	}, [modal, selected]);
	const receipt = active && RECEIPTS.find(({ slug }) => slug === active.slug);
	const closePanel = () => {
		returnFocusRef.current?.focus({ preventScroll: true });
		select(null);
	};

	return (
		<section ref={sectionRef} className="space-hero" id="universe" data-chapter="1" data-mode={mode} data-scene={scene} data-crowded={crowded} data-open={Boolean(active)} aria-labelledby="universe-heading">

			<div className="space-hero__intro">
				{/* The heading stays while a project is open and becomes the trail back. */}
				<h2 id="universe-heading" className="section-label space-hero__trail">
					{active ? (
						<>
							<button type="button" onClick={closePanel}>Projects</button>
							<span aria-hidden="true"> › </span>
							<span>{active.title}</span>
						</>
					) : (
						"Projects"
					)}
				</h2>
				<p className="space-hero__heading">
					Every star is
					<br />
					something I've built.
				</p>
				<p className="space-hero__tagline">
					{active && mode === "webgl" ? "Arrow keys move to the next star. Esc goes back." : "Pick a star. Open a receipt."}
				</p>

				<p className="receipt-count">{RECEIPTS.length} projects have a proof receipt</p>
				{scene !== "unavailable" && mode !== "static" && (
					<button type="button" className="btn-secondary" onClick={() => {
						rememberList(true);
						setPreferredList(true);
					}}>List view</button>
				)}
				{mode === "static" && scene === "ready" && !crowded && (
					<button type="button" className="btn-secondary" onClick={() => {
						rememberList(false);
						setPreferredList(false);
						setEngaged(false);
					}}>Show the galaxy</button>
				)}
			</div>

			<div ref={mapRef} className="starmap" data-has-selection={Boolean(active)}>
				{active && !modal && mode === "webgl" ? (
					<svg className="starmap__leader" aria-hidden="true" style={{ "--star": starCss(active.color) } as React.CSSProperties}>
						<line ref={leaderRef} x1="0" y1="0" x2="0" y2="0" />
					</svg>
				) : null}
				<div
					className="starmap__labels"
					role="group"
					aria-label={mode === "static" ? "Constellation list" : "Star map: one system per project"}
					inert={mode === "loading"}
					onKeyDown={(event) => {
						const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
						if (!step || mode !== "webgl") return;
						const visible = systems
							.map(({ slug }) => labelRefs.current.get(slug))
							.filter((label): label is HTMLElement => Boolean(label && label.dataset.offscreen !== "true"));
						const index = visible.indexOf(document.activeElement as HTMLElement);
						if (index < 0) return;
						event.preventDefault();
						visible[(index + step + visible.length) % visible.length]?.focus();
					}}
					onFocusCapture={() => {
						if (mode === "static" && scene === "slow") setEngaged(true);
					}}
					onPointerDownCapture={() => {
						if (mode === "static" && scene === "slow") setEngaged(true);
					}}
				>
					{systems.map((p) => (
						<button
							key={p.slug}
							type="button"
							ref={(el) => {
								if (el) labelRefs.current.set(p.slug, el);
								else labelRefs.current.delete(p.slug);
							}}
							className="star-label"
							data-lit={hovered === p.slug || selected === p.slug}
							style={{ "--star": starCss(p.color) } as React.CSSProperties}
							aria-pressed={selected === p.slug}
							tabIndex={mode === "static" || (mode === "webgl" && tabStop === p.slug) ? 0 : -1}
							data-tab-stop={tabStop === p.slug}
							onPointerEnter={() => setHovered(p.slug)}
							onPointerLeave={() => setHovered(null)}
							onFocus={() => {
								setHovered(p.slug);
								setTabStop(p.slug);
							}}
							onBlur={() => setHovered(null)}
							onClick={() => select(selected === p.slug ? null : p.slug)}
						>
							<span className="star-label__dot" aria-hidden />
							<span className="star-label__name">{p.title}</span>
							<span className="star-label__meta">
								<ProjectStatusPill status={p.status} className="star-label__status" />
								<span className="star-label__metric">{p.line}</span>
							</span>
						</button>
					))}
				</div>

				{active ? (
					<div
						ref={panelRef}
						tabIndex={-1}
						className="system-panel"
						role={modal ? "dialog" : "region"}
						aria-modal={modal || undefined}
						aria-labelledby="system-panel-title"
						style={{ "--star": starCss(active.color) } as React.CSSProperties}
						onKeyDown={(event) => {
							if (!modal || event.key !== "Tab") return;
							const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
							if (!items.length) return;
							const first = items[0];
							const last = items[items.length - 1];
							const current = document.activeElement;
							if (event.shiftKey && (current === first || current === event.currentTarget)) {
								event.preventDefault();
								last.focus();
							} else if (!event.shiftKey && current === last) {
								event.preventDefault();
								first.focus();
							}
						}}
						onTouchStart={(event) => {
							const onHandle = (event.target as HTMLElement).closest(".system-panel__handle");
							swipeRef.current = { y: event.touches[0].clientY, armed: Boolean(onHandle) || event.currentTarget.scrollTop <= 0 };
						}}
						onTouchEnd={(event) => {
							const start = swipeRef.current;
							swipeRef.current = null;
							if (!modal || !start?.armed) return;
							if (event.changedTouches[0].clientY - start.y > 80) closePanel();
						}}
					>
						{modal ? <div className="system-panel__handle" aria-hidden /> : null}
						<button type="button" className="system-panel__close" aria-label="Back to map" onClick={closePanel}>
							<span aria-hidden="true">×</span>
						</button>
						<div className="system-panel__head">
							<span className="system-panel__dot" aria-hidden="true" />
							<h2 id="system-panel-title" className="system-panel__title">{active.title}</h2>
							<ProjectStatusPill status={active.status} />
						</div>
						<p className="system-panel__tagline">{active.tagline}</p>
						{receipt ? (
							<PanelReceipt key={receipt.id} receipt={receipt} />
						) : active.metrics[0] ? (
							<p className="system-panel__proof">
								<b>{active.metrics[0].value}</b> {active.metrics[0].label}
							</p>
						) : null}
						<div className="system-panel__actions">
							<PanelLink link={active.primary} onNavigate={() => select(null)} />
							<a
								href={`#work-${active.slug}`}
								className="text-link"
								onClick={(event) => {
									const row = document.getElementById(`work-${active.slug}`);
									if (!row) return;
									event.preventDefault();
									select(null);
									row.scrollIntoView({ behavior: getReducedMotion() ? "auto" : "smooth", block: "start" });
								}}
							>
								See it below <span aria-hidden="true">↓</span>
							</a>
						</div>
					</div>
				) : null}
			</div>
		</section>
	);
}
