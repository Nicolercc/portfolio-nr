import { Sky } from "../components/layouts/Sky";
import { starTint } from "../data/starSystems";
import { BriefPage } from "../components/BriefPage";
import { useParams, Link } from "react-router-dom";
import { useEffect, useId, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useReducedMotion } from "../lib/motionPreference";
import {
	getProject,
	getProjectMetadata,
	getNextProjectSlug,
	type ProjectMedia,
	type ProjectCaseStudy,
	type CaseStudyGlanceItem,
	type CaseStudyWalkthroughStep,
	type CaseStudyDecisionCard,
	type CaseStudyArchitectureLayer,
	type CaseStudyPersona,
	type CaseStudyDesignSection,
	type CaseStudyResearchPlan,
	type CaseStudyComprehensionDecisions,
	type CaseStudyAccessibilityEvidence,
} from "../data/projects";
import { CASE_STUDY_MEDIA } from "../data/caseStudyMedia.generated";
import { PROFILE } from "../data/profile";
import { setDocumentMeta } from "../lib/documentMeta";
import { ArrowUpRight, Play } from "lucide-react";
import NotFound from "./NotFound";
import { ProjectStatusPill } from "../components/ProjectStatusPill";

const GLANCE_PROOF_LABELS = new Set([
	"Status",
	"Capstone",
	"Integrations",
	"Core stack",
	"Product type",
	"Core interaction",
]);

type ImpactifyIssue = {
	id: string;
	label: string;
	briefing: string;
	sourceNote: string;
	actionLabel: string;
	actionPath: string;
};

const IMPACTIFY_ISSUES: ImpactifyIssue[] = [
	{
		id: "housing",
		label: "Housing",
		briefing:
			"Rent and zoning decisions are moving faster than most residents can track. Impactify turns the week into one plain-English briefing, then points the user toward the representative or local action most connected to the issue.",
		sourceNote:
			"Static demo state · mirrors Impactify's issue-card flow",
		actionLabel: "Read housing briefings",
		actionPath: "/news",
	},
	{
		id: "immigration",
		label: "Immigration",
		briefing:
			"Immigration coverage often leaves readers with urgency but no next step. This loop frames what changed, who is affected, and one concrete civic action a busy user can take without opening five tabs.",
		sourceNote:
			"Static demo state · mirrors Impactify's issue-card flow",
		actionLabel: "Open civic news",
		actionPath: "/news",
	},
	{
		id: "democracy",
		label: "Democracy",
		briefing:
			"Voting-rights and representation stories only become useful when they connect back to the person reading. Impactify pairs the briefing with a reps pathway so the user can move from context to contact.",
		sourceNote:
			"Static demo state · mirrors Impactify's issue-card flow",
		actionLabel: "Find representatives",
		actionPath: "/reps",
	},
];

function getImpactifyActionHref(liveHref: string | undefined, actionPath: string) {
	if (!liveHref) {
		return undefined;
	}

	try {
		return new URL(actionPath, liveHref).toString();
	} catch {
		return liveHref;
	}
}

function hasStructuredCaseStudyContent(cs: ProjectCaseStudy): boolean {
	return Boolean(
		cs.atAGlance?.length ||
			cs.walkthrough?.length ||
			cs.persona ||
			cs.architectureLayers?.length ||
			cs.decisionCards?.length,
	);
}

function hasDecisionCardFields(card: CaseStudyDecisionCard): boolean {
	return Boolean(card.context || card.tradeOff || card.result || card.body);
}

type FadeUpProps = {
	initial: { opacity: number; y?: number };
	whileInView: { opacity: number; y?: number };
	viewport: { once: boolean };
	transition: { duration: number; ease: readonly [number, number, number, number] };
};

function SectionLabel({
	children,
	accent = "rose",
}: {
	children: ReactNode;
	accent?: "rose" | "green";
}) {
	return (
		<h2
			className={`text-caption uppercase ${ accent === "green" ? "text-green" : "text-rose" } font-sans font-semibold tracking-[0.12em] text-rose-light`}
		>
			{children}
		</h2>
	);
}

function FeaturedDecisionSection({
	card,
	fadeUp,
}: {
	card: CaseStudyDecisionCard;
	fadeUp: FadeUpProps;
}) {
	return (
		<section className="px-6 md:px-20 py-12 border-b border-white/5 bg-white/[0.015]">
			<motion.div {...fadeUp} className="max-w-screen-xl mx-auto space-y-5">
				<SectionLabel accent="green">Key Engineering Decision</SectionLabel>
				<DecisionCardItem card={card} />
			</motion.div>
		</section>
	);
}

function AtAGlanceSection({
	items,
	fadeUp,
	keyDecisionSummary,
}: {
	items: CaseStudyGlanceItem[];
	fadeUp: FadeUpProps;
	keyDecisionSummary?: string;
}) {
	return (
		<section className="px-6 md:px-20 py-14 border-b border-white/5 bg-white/[0.01]">
			<div className="max-w-screen-xl mx-auto space-y-8">
				{keyDecisionSummary && (
					<motion.div
						{...fadeUp}
						className="rounded-md border border-green/20 bg-green/[0.03] p-5 md:p-6 space-y-2 min-w-0"
					>
						<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
							Key Decision
						</p>
						<p className="text-sm leading-relaxed text-green/90 break-words">
							{keyDecisionSummary}
						</p>
					</motion.div>
				)}
				<SectionLabel>At a Glance</SectionLabel>
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
					{items.map((item) => (
						<motion.div
							key={item.label}
							{...fadeUp}
							className="rounded-md border border-white/5 bg-white/[0.02] p-5 space-y-2 min-w-0"
						>
							<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								{item.label}
							</p>
							<p
								className={`text-sm leading-relaxed break-words ${ GLANCE_PROOF_LABELS.has(item.label) ? "text-green/90 text-caption uppercase tracking-wider" : "text-muted-foreground" } font-sans font-semibold tracking-[0.12em] text-rose-light`}
							>
								{item.value}
							</p>
						</motion.div>
					))}
				</div>
			</div>
		</section>
	);
}

function PersonaSection({
	persona,
	fadeUp,
}: {
	persona: CaseStudyPersona;
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-6 border-t border-white/5 pt-16">
			<div className="space-y-2">
				<SectionLabel>Design Persona</SectionLabel>
				<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
					Not validated user research — a scenario for product decisions
				</p>
			</div>
			<div className="rounded-md border border-white/5 bg-white/[0.02] p-6 md:p-8 space-y-5">
				<p className="font-serif text-2xl text-white/90">{persona.name}</p>
				<p className="text-muted-foreground leading-relaxed text-sm max-w-2xl">
					{persona.summary}
				</p>
				<div className="flex flex-wrap gap-2">
					{persona.issueAreas.map((area) => (
						<span
							key={area}
							className="px-3 py-1 border border-green/20 rounded-full font-mono text-caption text-green/80"
						>
							{area}
						</span>
					))}
				</div>
				<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
					Time budget · {persona.timeConstraint}
				</p>
			</div>
		</motion.div>
	);
}

function ImpactifyIssueLoopCard({ liveHref }: { liveHref?: string }) {
	const reduceMotion = useReducedMotion();
	const [selectedIssueId, setSelectedIssueId] = useState(IMPACTIFY_ISSUES[0].id);
	const selectedIssue =
		IMPACTIFY_ISSUES.find((issue) => issue.id === selectedIssueId) ??
		IMPACTIFY_ISSUES[0];
	const contentId = useId();
	const actionHref = getImpactifyActionHref(liveHref, selectedIssue.actionPath);
	const transition = reduceMotion
		? { duration: 0.15, ease: [0.16, 1, 0.3, 1] as const }
		: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const };

	return (
		<motion.div
			initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
			whileInView={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
			viewport={{ once: true }}
			transition={transition}
			className="space-y-6 border-t border-white/5 pt-16"
		>
			<div className="space-y-2">
				<SectionLabel>Core Loop Prototype</SectionLabel>
				<p className="text-muted-foreground leading-relaxed text-sm max-w-2xl">
					Pick an issue, get the briefing, then take one clear next step.
				</p>
			</div>

			<div className="rounded-md border border-white/5 bg-white/[0.02] p-5 md:p-6 space-y-6 min-w-0 overflow-hidden">
				<div
					className="flex flex-wrap gap-3"
					role="group"
					aria-label="Select a civic issue"
				>
					{IMPACTIFY_ISSUES.slice(0, 3).map((issue) => {
						const selected = issue.id === selectedIssue.id;

						return (
							<button
								key={issue.id}
								type="button"
								aria-pressed={selected}
								aria-controls={contentId}
								onClick={() => setSelectedIssueId(issue.id)}
								className={`min-h-[44px] rounded-full border px-4 py-2 font-mono text-caption transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green ${ selected ? "border-green/60 bg-green/15 text-green" : "border-white/10 bg-black/20 text-muted-foreground hover:border-rose/40 hover:text-white" }`}
							>
								{issue.label}
							</button>
						);
					})}
				</div>

				<div
					id={contentId}
					aria-live="polite"
					className="rounded-md border border-white/5 bg-black/20 p-5 md:p-6 min-h-[260px] md:min-h-[236px]"
				>
					<AnimatePresence mode="wait">
						<motion.div
							key={selectedIssue.id}
							initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
							animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
							exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
							transition={transition}
							className="space-y-5"
						>
							<div className="flex items-start justify-between gap-4">
								<div className="space-y-2">
									<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
										Selected Issue
									</p>
									<h3 className="font-serif text-2xl text-white/90">
										{selectedIssue.label}
									</h3>
								</div>
								<span className="shrink-0 rounded-full border border-green/20 px-3 py-1 font-mono text-caption text-green/80">
									One action
								</span>
							</div>

							<p className="text-muted-foreground leading-relaxed text-sm md:text-base break-words">
								{selectedIssue.briefing}
							</p>
							<p className="border-l border-white/10 pl-4 font-mono text-caption normal-case leading-relaxed text-white/60 break-words">
								<span className="text-muted-foreground">
									Source note ·{" "}
								</span>
								{selectedIssue.sourceNote}
							</p>
							{actionHref && (
								<a
									href={actionHref}
									target="_blank"
									rel="noreferrer"
									className="inline-flex min-h-[44px] items-center justify-center gap-3 rounded-full border border-rose/30 bg-rose/5 px-5 py-3 font-mono text-caption text-rose transition-colors hover:border-rose/60 hover:bg-rose/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
								>
									{selectedIssue.actionLabel}
									<ArrowUpRight size={12} aria-hidden="true" />
								</a>
							)}
						</motion.div>
					</AnimatePresence>
				</div>
			</div>
		</motion.div>
	);
}

function WalkthroughSection({
	steps,
	title,
	fadeUp,
	sectionLabel = "Product Walkthrough",
}: {
	steps: CaseStudyWalkthroughStep[];
	title: string;
	fadeUp: FadeUpProps;
	sectionLabel?: string;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-10 border-t border-white/5 pt-16 min-w-0">
			<SectionLabel>{sectionLabel}</SectionLabel>
			<ol className="space-y-10">
				{steps.map((step, index) => {
					const visual = step.media;

					return (
						<li
							key={step.title}
							className={
								visual
									? "grid grid-cols-1 md:grid-cols-12 gap-8 items-start min-w-0"
									: "space-y-4 border-b border-white/5 pb-10 last:border-0 last:pb-0 min-w-0"
							}
						>
							<div className={visual ? "md:col-span-5 space-y-4 min-w-0" : "space-y-4 min-w-0"}>
								<span className="font-mono text-caption text-rose/90">
									/0{index + 1}
								</span>
								<h3 className="font-serif text-xl text-white/85 break-words">
									{step.title}
								</h3>
								<p className="text-muted-foreground leading-relaxed text-sm break-words">
									{step.description}
								</p>
							</div>
							{visual && (
								<div className="md:col-span-7 aspect-video bg-muted rounded-md overflow-hidden border border-white/5 relative min-w-0">
									<img
										src={visual}
										alt={`${title} — ${step.title}`}
										className={`absolute inset-0 h-full w-full object-top grayscale hover:grayscale-0 transition-all duration-700 ${
											step.mediaFit === "contain"
												? "object-contain bg-black"
												: "object-cover"
										}`}
										loading="lazy"
										decoding="async"
									/>
								</div>
							)}
						</li>
					);
				})}
			</ol>
		</motion.div>
	);
}

function ArchitectureLayersSection({
	layers,
	fadeUp,
}: {
	layers: CaseStudyArchitectureLayer[];
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-8 border-t border-white/5 pt-16">
			<SectionLabel accent="green">Technical Architecture</SectionLabel>
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				{layers.map((layer, index) => (
					<div
						key={layer.title}
						className="rounded-md border border-white/5 bg-white/[0.02] p-5 space-y-3 min-w-0"
					>
						<div className="flex items-center gap-3">
							<span className="font-mono text-caption text-green/80">
								{String(index + 1).padStart(2, "0")}
							</span>
							<h3 className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								{layer.title}
							</h3>
						</div>
						<p className="text-muted-foreground leading-relaxed text-sm break-words">
							{layer.description}
						</p>
					</div>
				))}
			</div>
		</motion.div>
	);
}

const PILL_LINK_CLASS = "btn-secondary";

/** Framed, full-colour image with intrinsic size from the asset manifest. */
function ManifestImage({ src }: { src: string }) {
	const entry = CASE_STUDY_MEDIA[src];

	if (!entry) {
		if (import.meta.env.DEV) {
			console.warn(`No manifest entry for ${src}; run the asset scripts.`);
		}
		return null;
	}

	return (
		<div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
			<img
				src={src}
				alt={entry.alt}
				width={entry.width}
				height={entry.height}
				className="block h-auto w-full"
				loading="lazy"
				decoding="async"
			/>
		</div>
	);
}

function CaptionedFigure({ src, caption }: { src: string; caption: string }) {
	return (
		<figure className="space-y-3 min-w-0">
			<ManifestImage src={src} />
			<figcaption className="text-muted-foreground leading-relaxed text-sm break-words">
				{caption}
			</figcaption>
		</figure>
	);
}

function DesignSection({
	section,
	fadeUp,
}: {
	section: CaseStudyDesignSection;
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-10 border-t border-white/5 pt-16 min-w-0">
			<div className="space-y-6">
				<SectionLabel>{section.heading}</SectionLabel>
				<p className="text-muted-foreground leading-relaxed max-w-3xl text-base">
					{section.intro}
				</p>
			</div>

			<CaptionedFigure {...section.lead} />

			<div className="grid grid-cols-1 md:grid-cols-2 gap-8">
				{section.pair.map((figure) => (
					<CaptionedFigure key={figure.src} {...figure} />
				))}
			</div>

			<div className="grid grid-cols-1 sm:grid-cols-2 gap-8 max-w-2xl">
				{section.details.map((figure) => (
					<CaptionedFigure key={figure.src} {...figure} />
				))}
			</div>

			{section.comparison && (
				<figure className="space-y-3 min-w-0">
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						{section.comparison.images.map((src) => (
							<ManifestImage key={src} src={src} />
						))}
					</div>
					<figcaption className="text-muted-foreground leading-relaxed text-sm">
						{section.comparison.caption}
					</figcaption>
				</figure>
			)}

			<div className="space-y-4">
				<a
					href={section.fileUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={PILL_LINK_CLASS}
				>
					{section.fileLabel}
					<span className="sr-only"> (opens in a new tab)</span>
					<ArrowUpRight size={12} aria-hidden="true" />
				</a>
				<p className="text-xs text-muted-foreground leading-relaxed">
					{section.credit}
				</p>
			</div>
		</motion.div>
	);
}

function ResearchPlanSection({
	plan,
	fadeUp,
}: {
	plan: CaseStudyResearchPlan;
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-8 border-t border-white/5 pt-16 min-w-0">
			<div className="space-y-6">
				<SectionLabel>{plan.heading}</SectionLabel>
				<p className="text-muted-foreground leading-relaxed max-w-3xl text-base">
					{plan.intro}
				</p>
			</div>

			{/* Status stays a plan until real session notes exist; never describe planned sessions as findings. */}
			<dl className="rounded-md border border-white/5 bg-white/[0.02] p-5 md:p-6 space-y-5 text-sm">
				{plan.items.map((item) => (
					<div key={item.label} className="space-y-1">
						<dt className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
							{item.label}
						</dt>
						<dd className="text-muted-foreground leading-relaxed break-words">
							{Array.isArray(item.value) ? (
								<ul className="list-disc space-y-1 pl-5">
									{item.value.map((line) => (
										<li key={line}>{line}</li>
									))}
								</ul>
							) : (
								item.value
							)}
						</dd>
					</div>
				))}
			</dl>

			<a href={plan.planUrl} className={PILL_LINK_CLASS}>
				{plan.planLabel}
				<ArrowUpRight size={12} aria-hidden="true" />
			</a>
		</motion.div>
	);
}

function ComprehensionDecisionsSection({
	block,
	fadeUp,
}: {
	block: CaseStudyComprehensionDecisions;
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-8 border-t border-white/5 pt-16 min-w-0">
			<div className="space-y-6">
				<SectionLabel>{block.heading}</SectionLabel>
				<p className="text-muted-foreground leading-relaxed max-w-3xl text-base">
					{block.intro}
				</p>
			</div>
			<ol className="grid grid-cols-1 lg:grid-cols-2 gap-4">
				{block.items.map((item, index) => (
					<li
						key={item.title}
						className="rounded-md border border-white/5 bg-white/[0.02] p-5 space-y-2 min-w-0"
					>
						<h3 className="font-serif text-lg text-white/85 break-words">
							<span className="font-mono text-caption not-italic text-rose/90 mr-3" aria-hidden="true">
								{String(index + 1).padStart(2, "0")}
							</span>
							{item.title}
						</h3>
						<p className="text-muted-foreground leading-relaxed text-sm break-words">
							{item.description}
						</p>
					</li>
				))}
			</ol>
		</motion.div>
	);
}

/**
 * A real table from md up; stacked cards below md. Only one is ever displayed,
 * so assistive technology never reads the rows twice.
 */
function AccessibilityEvidenceSection({
	evidence,
	fadeUp,
}: {
	evidence: CaseStudyAccessibilityEvidence;
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-8 border-t border-white/5 pt-16 min-w-0">
			<div className="space-y-6">
				<SectionLabel accent="green">{evidence.heading}</SectionLabel>
				<p className="text-muted-foreground leading-relaxed max-w-3xl text-base">
					{evidence.intro}
				</p>
			</div>

			<table className="hidden md:table w-full table-fixed border-collapse text-left text-sm">
				<caption className="sr-only">
					WCAG 2.2 criteria addressed in Sano's critical journey, with the change made and how it was verified
				</caption>
				<colgroup>
					<col className="w-[24%]" />
					<col className="w-[42%]" />
					<col className="w-[34%]" />
				</colgroup>
				<thead>
					<tr className="border-b border-white/10">
						<th scope="col" className="py-3 pr-4 text-caption font-normal uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
							Criterion
						</th>
						<th scope="col" className="py-3 pr-4 text-caption font-normal uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
							What changed
						</th>
						<th scope="col" className="py-3 text-caption font-normal uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
							How it was checked
						</th>
					</tr>
				</thead>
				<tbody>
					{evidence.rows.map((row) => (
						<tr key={row.criterion} className="border-b border-white/5 align-top">
							<th scope="row" className="py-4 pr-4 font-normal text-white/85 break-words">
								{row.criterion}
							</th>
							<td className="py-4 pr-4 text-muted-foreground leading-relaxed break-words">
								{row.change}
							</td>
							<td className="py-4 text-muted-foreground leading-relaxed break-words">
								{row.verification}
							</td>
						</tr>
					))}
				</tbody>
			</table>

			<ul className="md:hidden space-y-4">
				{evidence.rows.map((row) => (
					<li
						key={row.criterion}
						className="rounded-md border border-white/5 bg-white/[0.02] p-5 space-y-3 min-w-0"
					>
						<h3 className="text-sm text-white/85 break-words">{row.criterion}</h3>
						<dl className="space-y-3 text-sm">
							<div className="space-y-1">
								<dt className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">What changed</dt>
								<dd className="text-muted-foreground leading-relaxed break-words">{row.change}</dd>
							</div>
							<div className="space-y-1">
								<dt className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">How it was checked</dt>
								<dd className="text-muted-foreground leading-relaxed break-words">{row.verification}</dd>
							</div>
						</dl>
					</li>
				))}
			</ul>

			<div className="space-y-4 max-w-xl">
				<p className="text-muted-foreground leading-relaxed text-sm">{evidence.methodNote}</p>
				<p className="text-muted-foreground leading-relaxed text-sm">{evidence.recheck}</p>
			</div>

			<a
				href={evidence.findingsUrl}
				target="_blank"
				rel="noopener noreferrer"
				className={PILL_LINK_CLASS}
			>
				{evidence.findingsLabel}
				<span className="sr-only"> (opens in a new tab)</span>
				<ArrowUpRight size={12} aria-hidden="true" />
			</a>
		</motion.div>
	);
}

function DecisionCardItem({ card }: { card: CaseStudyDecisionCard }) {
	if (!hasDecisionCardFields(card)) {
		return (
			<div className="rounded-md border border-white/5 bg-white/[0.02] p-5 space-y-3">
				<h3 className="font-serif text-lg text-white/85">{card.title}</h3>
			</div>
		);
	}

	return (
		<div className="rounded-md border border-white/5 bg-white/[0.02] p-5 md:p-6 space-y-4 min-w-0">
			<dl className="space-y-3 text-sm">
				<div>
					<dt className="text-caption uppercase mb-1 font-sans font-semibold tracking-[0.12em] text-rose-light">
						Decision
					</dt>
					<dd className="font-serif text-lg text-white/85 break-words">{card.title}</dd>
				</div>
				{card.context && (
					<div>
						<dt className="text-caption uppercase mb-1 font-sans font-semibold tracking-[0.12em] text-rose-light">
							Context
						</dt>
						<dd className="text-muted-foreground leading-relaxed break-words">
							{card.context}
						</dd>
					</div>
				)}
				{card.tradeOff && (
					<div className="border-l-2 border-amber-500/40 pl-4">
						<dt className="text-caption uppercase mb-1 font-sans font-semibold tracking-[0.12em] text-rose-light">
							Trade-off
						</dt>
						<dd className="text-muted-foreground leading-relaxed break-words">
							{card.tradeOff}
						</dd>
					</div>
				)}
				{card.result && (
					<div>
						<dt className="text-caption uppercase mb-1 font-sans font-semibold tracking-[0.12em] text-rose-light">
							Result
						</dt>
						<dd className="text-muted-foreground leading-relaxed break-words">
							{card.result}
						</dd>
					</div>
				)}
				{card.body && (
					<div>
						<dt className="text-caption uppercase mb-1 font-sans font-semibold tracking-[0.12em] text-rose-light">
							Notes
						</dt>
						<dd className="text-muted-foreground leading-relaxed">
							{card.body}
						</dd>
					</div>
				)}
			</dl>
		</div>
	);
}

function DecisionCardsSection({
	cards,
	fadeUp,
}: {
	cards: CaseStudyDecisionCard[];
	fadeUp: FadeUpProps;
}) {
	return (
		<motion.div {...fadeUp} className="space-y-8">
			<SectionLabel>Engineering Decisions</SectionLabel>
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				{cards.map((card) => (
					<DecisionCardItem key={card.title} card={card} />
				))}
			</div>
		</motion.div>
	);
}

function CaseStudyMediaPlaceholder({ label }: { label: string }) {
	return (
		<>
			<div className="absolute inset-0 bg-rose/5 mix-blend-multiply" />
			<div className="absolute inset-0 opacity-[0.18] bg-[linear-gradient(rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.08)_1px,transparent_1px)] bg-[size:28px_28px]" />
			<div className="relative flex h-full w-full items-center justify-center">
				<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
					{label}
				</p>
			</div>
		</>
	);
}

function ArchitectureEvidencePanel({
	layers,
	title,
}: {
	layers?: CaseStudyArchitectureLayer[];
	title: string;
}) {
	if (!layers?.length) {
		return <CaseStudyMediaPlaceholder label="Detail shot coming soon" />;
	}

	return (
		<div className="absolute inset-0 flex flex-col justify-between border border-green/20 bg-[#0f1713] p-4 md:p-5 shadow-[inset_0_0_0_1px_rgba(74,222,128,0.06)]">
			<div className="space-y-1">
				<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
					Architecture Evidence
				</p>
				<p className="font-serif text-lg italic leading-tight text-white">
					{title}
				</p>
			</div>
			<ol className="grid grid-cols-1 gap-2">
				{layers.slice(0, 2).map((layer, index) => (
					<li
						key={layer.title}
						className="grid grid-cols-[2rem_1fr] gap-3 rounded-md border border-green/15 bg-black/25 p-2.5"
					>
						<span className="font-mono text-caption text-green">
							{String(index + 1).padStart(2, "0")}
						</span>
						<div className="min-w-0">
							<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								{layer.title}
							</p>
							<p className="line-clamp-2 text-xs leading-relaxed text-white/70">
								{layer.description}
							</p>
						</div>
					</li>
				))}
			</ol>
		</div>
	);
}

function CaseStudyHeroMedia({
	media,
	title,
}: {
	media: ProjectMedia;
	title: string;
}) {
	const reduceMotion = useReducedMotion();
	const [videoError, setVideoError] = useState(false);
	const staticFrame = media.poster ?? media.hero;
	const alt = media.alt ?? `${title} hero`;
	const motionClass = reduceMotion
		? "absolute inset-0 h-full w-full object-cover object-top"
		: "absolute inset-0 h-full w-full object-cover object-top grayscale hover:grayscale-0 transition-all duration-700 scale-105 group-hover:scale-100";
	const canPlayVideo = Boolean(media.video && !videoError);

	if (canPlayVideo) {
		if (reduceMotion) {
			if (staticFrame) {
				return (
					<img
						src={staticFrame}
						alt={alt}
						className={motionClass}
						loading="eager"
						decoding="async"
					/>
				);
			}

			return (
				<CaseStudyMediaPlaceholder label="Product demo" />
			);
		}

		return (
			<>
				{!staticFrame && <CaseStudyMediaPlaceholder label="" />}
				<video
					src={media.video}
					poster={staticFrame}
					controls
					preload="none"
					playsInline
					aria-label={`${title} demo video`}
					onError={() => setVideoError(true)}
					className={`${motionClass} z-[1]`}
				/>
				{!staticFrame && (
					<div className="pointer-events-none absolute inset-0 z-[2] flex flex-col items-center justify-center gap-4">
						<div className="rounded-full border border-white/10 bg-black/35 p-4 backdrop-blur-sm">
							<Play size={22} className="text-rose/80" fill="currentColor" />
						</div>
						<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
							Product demo · press play
						</p>
					</div>
				)}
			</>
		);
	}

	if (staticFrame) {
		return (
			<img
				src={staticFrame}
				alt={alt}
				className={motionClass}
				loading="eager"
				decoding="async"
			/>
		);
	}

	if (media.video && videoError) {
		return <CaseStudyMediaPlaceholder label="Demo video unavailable" />;
	}

	return <CaseStudyMediaPlaceholder label={media.placeholder ?? "Screenshot coming soon"} />;
}

export default function CaseStudy() {
	const { slug } = useParams();
	const project = slug ? getProject(slug) : undefined;
	const reduceMotion = useReducedMotion();

	useEffect(() => {
		window.scrollTo(0, 0);
	}, [slug]);

	useEffect(() => {
		if (!project) return;

		const { title, description, image } = getProjectMetadata(project);
		const fullStudy = project.kind === "case-study" ? project : undefined;
		setDocumentMeta({
			title: `${title} — ${PROFILE.name}`,
			description,
			path: `/projects/${project.slug}`,
			image,
			structuredData: {
				"@context": "https://schema.org",
				"@type": "CreativeWork",
				name: title,
				description,
				url: `${PROFILE.website}/projects/${project.slug}`,
				image: fullStudy?.media.hero ? `${PROFILE.website}${fullStudy.media.hero}` : undefined,
				author: {
					"@type": "Person",
					name: PROFILE.name,
					url: PROFILE.website,
				},
				keywords: fullStudy?.stack,
				about: fullStudy?.category,
			},
		});
	}, [project]);

	if (!project) {
		return <NotFound />;
	}

	if (project.kind === "brief") return <BriefPage project={project} />;

	const nextProjectKey = getNextProjectSlug(project.slug);
	const nextProject = getProject(nextProjectKey);

	if (!nextProject) {
		return <NotFound />;
	}

	const { caseStudy: cs, media, links, metrics } = project;
	const hasStructuredContent = hasStructuredCaseStudyContent(cs);
	const featuredDecision =
		cs.featuredDecisionTitle && cs.decisionCards?.length
			? cs.decisionCards.find((card) => card.title === cs.featuredDecisionTitle)
			: undefined;

	// Framer Motion Variants for smooth entrance
	const fadeUp = reduceMotion
		? {
				initial: { opacity: 0 },
				whileInView: { opacity: 1 },
				viewport: { once: true },
				transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] as const },
			}
		: {
				initial: { opacity: 0, y: 16 },
				whileInView: { opacity: 1, y: 0 },
				viewport: { once: true },
				transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] as const },
			};

	return (
		<>
		<Sky mode={{ kind: "record", tint: starTint(project.slug) }} />
		<AnimatePresence mode="wait">
			<motion.main
				key={slug}
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				exit={{ opacity: 0 }}
				className="text-foreground min-h-screen overflow-x-hidden selection:bg-rose/30 pb-20"
			>

				{/* ── HERO SECTION ── */}
				<header className="relative pt-40 md:pt-60 px-6 md:px-20 mb-20 max-w-full">
					<motion.div {...fadeUp}>
						<span className="section-label block max-w-full text-pretty">
							{project.category} — {project.year}
						</span>
						<h1
							data-route-heading
							tabIndex={-1}
							className="max-w-full text-title md:text-hero font-serif leading-[0.85] mb-12 tracking-tighter break-words focus:outline-none"
						>
							{project.title}
						</h1>
						<p className="max-w-2xl text-xl md:text-2xl text-muted-foreground italic border-l border-rose/20 pl-8 mb-8">
							{project.tagline}
						</p>
						{/* The lead answers a recruiter's first three questions: what it is, what I did, where to see it. */}
						<div className="mb-12 max-w-2xl space-y-5">
							<div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body text-muted-foreground">
								<ProjectStatusPill status={project.status} />
								<span>
									<span className="text-foreground">My role:</span> {project.role}
								</span>
							</div>
							{links.live || links.github ? (
								<div className="flex flex-wrap items-center gap-3">
									{links.live ? (
										<a href={links.live} target="_blank" rel="noopener noreferrer" className="btn-primary">
											{project.status === "prototype" ? "Open the live demo" : `Open ${project.shortTitle ?? project.title}`}
											<span aria-hidden="true"> ↗</span>
										</a>
									) : null}
									{links.github ? (
										<a href={links.github} target="_blank" rel="noopener noreferrer" className="btn-secondary">
											View the code<span className="sr-only"> for {project.title}</span>
											<span aria-hidden="true"> ↗</span>
										</a>
									) : null}
								</div>
							) : null}
						</div>
					</motion.div>

					{/* 1. CINEMATIC HERO IMAGE/VIDEO */}
					<motion.div
						initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
						animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
						transition={reduceMotion ? { duration: 0.15 } : { duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
						className="relative w-full aspect-[21/9] bg-muted rounded-md overflow-hidden group border border-white/5"
					>
						<CaseStudyHeroMedia media={media} title={project.title} />
					</motion.div>
				</header>

				{cs.atAGlance && cs.atAGlance.length > 0 && cs.featuredDecisionSummary && (
					<AtAGlanceSection
						items={cs.atAGlance}
						fadeUp={fadeUp}
						keyDecisionSummary={cs.featuredDecisionSummary}
					/>
				)}

				{metrics && metrics.length > 0 && (
					<div className="px-6 md:px-20 py-10 border-y border-white/5 bg-white/[0.01]">
						<div className="max-w-screen-xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
							{metrics.map((m) => (
								<div key={m.label} className="space-y-1">
									<p className="font-mono text-3xl md:text-4xl font-bold text-white tracking-tighter">
										{m.value}
									</p>
									<p className="text-caption uppercase mt-1 font-sans font-semibold tracking-[0.12em] text-rose-light">
										{m.label}
									</p>
								</div>
							))}
						</div>
					</div>
				)}

				{cs.atAGlance && cs.atAGlance.length > 0 && !cs.featuredDecisionSummary && (
					<AtAGlanceSection items={cs.atAGlance} fadeUp={fadeUp} />
				)}

				{featuredDecision && (
					<FeaturedDecisionSection card={featuredDecision} fadeUp={fadeUp} />
				)}

				{/* ── NARRATIVE GRID ── */}
				<section className="px-6 md:px-20 py-20 grid grid-cols-1 md:grid-cols-12 gap-12 md:gap-x-8 xl:gap-x-20 max-w-full">
					{/* Metadata Sidebar */}
					<aside className="md:col-span-4 space-y-16 min-w-0">
						<div className="space-y-4">
							<h2 className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								Tech Stack
							</h2>
							<div className="flex flex-wrap gap-2">
								{project.stack.map((tech) => (
									<span
										key={tech}
										className="px-3 py-1 border border-white/10 rounded-full font-mono text-caption text-muted-foreground"
									>
										{tech}
									</span>
								))}
							</div>
						</div>
						<div className="space-y-4">
							<h2 className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								Role
							</h2>
							<p className="font-serif text-lg italic opacity-70 leading-relaxed">
								{project.role}
							</p>
						</div>
						<div className="space-y-3 pt-4 border-t border-white/5">
							{links.live && (
								<a
									href={links.live}
									target="_blank"
									rel="noreferrer"
									className="btn-primary w-full"
								>
									View live site <span aria-hidden="true">↗</span>
								</a>
							)}
							{links.github && (
								<a
									href={links.github}
									target="_blank"
									rel="noreferrer"
									className="btn-secondary w-full"
								>
									Source code <span aria-hidden="true">↗</span>
								</a>
							)}
						</div>
					</aside>

					{/* Main Story Content */}
					<div className="md:col-span-8 space-y-20 min-w-0">
						{hasStructuredContent && (
							<motion.div {...fadeUp} className="space-y-6">
								<SectionLabel>Product Thesis</SectionLabel>
								<p className="max-w-[48ch] text-xl md:text-2xl font-serif italic leading-snug text-white/90">
									{cs.thesis}
								</p>
							</motion.div>
						)}

						{/* 2. THE FEATURE SPLIT: TEXT + VISUAL */}
						<div className="grid grid-cols-1 xl:grid-cols-2 gap-12 items-center">
							<motion.div {...fadeUp} className="space-y-6">
								<SectionLabel>
									{hasStructuredContent ? "The Problem" : "The Vision"}
								</SectionLabel>
								<p className="max-w-[65ch] text-lg md:text-xl leading-relaxed text-white/85">
									{hasStructuredContent
										? cs.problem
										: `${cs.problem.split(".")[0]}.`}
								</p>
							</motion.div>

							<motion.div
								{...fadeUp}
								className="aspect-video bg-muted rounded-md overflow-hidden border border-white/5 relative group"
							>
								{media.detail ? (
									<img
										src={media.detail}
										alt={media.alt ?? `${project.title} product detail`}
										className="absolute inset-0 h-full w-full object-cover object-top-left grayscale hover:grayscale-0 transition-all duration-700"
										loading="lazy"
										decoding="async"
									/>
								) : (
									<ArchitectureEvidencePanel
										layers={cs.architectureLayers}
										title={project.title}
									/>
								)}
							</motion.div>
						</div>

						{cs.persona && (
							<PersonaSection persona={cs.persona} fadeUp={fadeUp} />
						)}

						{hasStructuredContent && (
							<motion.div {...fadeUp} className="space-y-6 border-t border-white/5 pt-16">
								<SectionLabel>The Solution</SectionLabel>
								<p className="text-muted-foreground leading-relaxed max-w-3xl text-base">
									{cs.solution}
								</p>
							</motion.div>
						)}

						{project.slug === "impactify" && (
							<ImpactifyIssueLoopCard liveHref={links.live} />
						)}

						{cs.comprehensionDecisions && (
							<ComprehensionDecisionsSection
								block={cs.comprehensionDecisions}
								fadeUp={fadeUp}
							/>
						)}

						{cs.walkthrough && cs.walkthrough.length > 0 && (
							<WalkthroughSection
								steps={cs.walkthrough}
								title={project.title}
								fadeUp={fadeUp}
								sectionLabel="Product Walkthrough"
							/>
						)}

						{cs.accessibilityEvidence && (
							<AccessibilityEvidenceSection
								evidence={cs.accessibilityEvidence}
								fadeUp={fadeUp}
							/>
						)}

						{cs.designSection && (
							<DesignSection section={cs.designSection} fadeUp={fadeUp} />
						)}

						{cs.researchPlan && (
							<ResearchPlanSection plan={cs.researchPlan} fadeUp={fadeUp} />
						)}

						{/* 3. DOUBLE SPREAD: MOBILE/DESKTOP OR TWO SCREENS // UNCOMMENT WHEN IMAGES ARE READY */}
						{/* <div className="space-y-12">
							<h2 className="text-caption uppercase text-center font-sans font-semibold tracking-[0.12em] text-rose-light">
								Interface Dynamics
							</h2>
							<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
								<motion.div
									{...fadeUp}
									className="aspect-[4/5] bg-card rounded-md border border-white/5 overflow-hidden"
								>
									<div className="relative h-full w-full flex items-center justify-center bg-white/[0.02]">
										<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
											Mobile screenshot soon
										</p>
									</div>
								</motion.div>
								<motion.div
									{...fadeUp}
									className="aspect-[4/5] bg-card rounded-md border border-white/5 overflow-hidden"
								>
									<div className="relative h-full w-full flex items-center justify-center bg-white/[0.02]">
										<p className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
											Desktop screenshot soon
										</p>
									</div>
								</motion.div>
							</div>
						</div> */}

						<div className="space-y-16 pt-16 border-t border-white/5">
							{(() => {
								const remainingDecisions = cs.decisionCards?.filter(
									(card) => card.title !== cs.featuredDecisionTitle,
								);

								if (remainingDecisions && remainingDecisions.length > 0) {
									return (
										<DecisionCardsSection
											cards={remainingDecisions}
											fadeUp={fadeUp}
										/>
									);
								}

								if (!cs.featuredDecisionTitle && cs.decisionCards?.length) {
									return (
										<DecisionCardsSection
											cards={cs.decisionCards}
											fadeUp={fadeUp}
										/>
									);
								}

								if (!cs.decisionCards?.length) {
									return (
										<div className="space-y-6">
											<SectionLabel>Engineering Decisions</SectionLabel>
											<p className="text-muted-foreground leading-relaxed max-w-3xl text-base">
												{cs.decisions}
											</p>
										</div>
									);
								}

								return null;
							})()}

							{cs.architectureLayers && cs.architectureLayers.length > 0 && (
								<ArchitectureLayersSection
									layers={cs.architectureLayers}
									fadeUp={fadeUp}
								/>
							)}

							<div className="grid grid-cols-1 md:grid-cols-2 gap-12 border-t border-white/5 pt-12">
								<div className="space-y-4">
									<SectionLabel>UX Philosophy</SectionLabel>
									<p className="text-muted-foreground leading-relaxed text-sm">
										{cs.ux}
									</p>
								</div>
								<div className="space-y-4">
									<SectionLabel accent="green">Performance</SectionLabel>
									<p className="text-muted-foreground leading-relaxed text-sm">
										{cs.performance}
									</p>
								</div>
							</div>
						</div>
					</div>
				</section>

				{cs.lessons && cs.lessons.length > 0 && (
				<section className="px-6 md:px-20 py-14 border-t border-white/5 max-w-screen-xl mx-auto">
					<div className="grid grid-cols-1 md:grid-cols-12 gap-20 md:gap-x-8 xl:gap-x-20">
						<div className="md:col-span-4 space-y-4 min-w-0">
							<h2 className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								Impact
							</h2>
							<p className="text-base md:text-lg leading-relaxed text-white/80 break-words">
								{cs.impact}
							</p>
						</div>
						<div className="md:col-span-8 space-y-8 min-w-0">
							<h2 className="text-caption uppercase font-sans font-semibold tracking-[0.12em] text-rose-light">
								Retrospective
							</h2>
							<ul className="space-y-6">
								{cs.lessons.map((lesson, i) => (
									<li
										key={i}
										className="flex gap-6 items-start border-b border-white/5 pb-6 last:border-0 min-w-0"
									>
										<span className="font-mono text-caption text-rose/90 mt-1 shrink-0">
											/0{i + 1}
										</span>
										<p className="text-sm text-muted-foreground leading-relaxed break-words">
											{lesson}
										</p>
									</li>
								))}
							</ul>
						</div>
					</div>
				</section>
				)}

				{cs.nextSteps && (
					<section className="px-6 md:px-20 py-16 border-t border-white/5">
						<div className="max-w-screen-xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-12">
							<div className="md:col-span-4">
								<h2 className="text-caption uppercase mb-4 font-sans font-semibold tracking-[0.12em] text-rose-light">
									If I Had More Time
								</h2>
								<p className="font-serif text-2xl italic text-white/70 leading-relaxed">
									What comes next.
								</p>
							</div>
							<div className="md:col-span-8">
								<p className="max-w-[70ch] text-white/75 leading-relaxed text-base border-l border-white/10 pl-8 break-words">
									{cs.nextSteps}
								</p>
							</div>
						</div>
					</section>
				)}

				{/* ── NEXT PROJECT FOOTER ── */}
				<footer className="relative py-60 px-6 overflow-hidden border-t border-white/5 group mt-40">
					<div aria-hidden="true" data-a11y-decorative className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[25vw] font-serif italic text-white/[0.015] whitespace-nowrap select-none pointer-events-none transition-transform duration-700 group-hover:scale-110">
						{nextProject.title}
					</div>

					<div className="relative z-10 max-w-screen-xl mx-auto text-center">
						<span className="section-label mb-10 block font-mono text-rose/90">
							Next Journey
						</span>
						<Link
							to={`/projects/${nextProjectKey}`}
							className="group relative inline-block"
						>
							<h2 className="text-title md:text-hero font-serif leading-none transition-all duration-700 group-hover:text-rose">
								{nextProject.title}
							</h2>
							<div className="mt-10 flex flex-col items-center">
								<div className="h-[1px] w-12 bg-rose transition-all duration-700 group-hover:w-48" />
								<div className="mt-6 text-caption uppercase group-hover:opacity-100 group-hover:translate-y-2 transition-all font-sans font-semibold tracking-[0.12em] text-rose-light">
									Discover More
								</div>
							</div>
						</Link>
					</div>
				</footer>
			</motion.main>
		</AnimatePresence>
		</>
	);
}
