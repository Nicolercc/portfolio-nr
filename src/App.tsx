import { lazy, Suspense, useEffect, useRef } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Analytics } from "@vercel/analytics/react";
import { useReducedMotion } from "./lib/motionPreference";
import { Footer } from "./components/layouts/Footer";
import { Navbar } from "./components/layouts/Navbar";
import Home from "./pages/home";
import NotFound from "./pages/NotFound";

const ProjectsIndex = lazy(() => import("./pages/ProjectsIndex"));
const CaseStudy = lazy(() => import("./pages/CaseStudy"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));

function RouteFocusManager() {
	const location = useLocation();
	const firstRender = useRef(true);

	useEffect(() => {
		if (firstRender.current) {
			firstRender.current = false;
			return;
		}

		if (location.hash) return;

		const frame = window.requestAnimationFrame(() => {
			const heading =
				document.querySelector<HTMLElement>("[data-route-heading]") ??
				document.querySelector<HTMLElement>("main h1, main h2");

			heading?.focus({ preventScroll: true });
		});

		return () => window.cancelAnimationFrame(frame);
	}, [location.pathname, location.hash]);

	return null;
}

export default function App() {
	const reduced = useReducedMotion();
	return (
		<MotionConfig reducedMotion={reduced ? "always" : "never"}>
		<Suspense fallback={<div className="bg-[#0d0d0d] min-h-screen" />}>
			<a href="#main-content" className="skip-link">
				Skip to content
			</a>
			<RouteFocusManager />
			<Navbar />
			<Routes>
				<Route path="/" element={<Home />} />
				<Route path="/projects" element={<ProjectsIndex />} />
				<Route path="/projects/:slug" element={<CaseStudy />} />
				{/* Legacy URL; same case study as /projects/:slug */}
				<Route path="/work/:slug" element={<CaseStudy />} />

				<Route path="/blog" element={<Blog />} />
				<Route path="/blog/:slug" element={<BlogPost />} />

				<Route path="*" element={<NotFound />} />
			</Routes>
			<Footer />
			{/* Cookieless page-view counts, served from this site's own domain (allowed by the CSP in vercel.json).
			    Only on Vercel production builds: elsewhere /_vercel/insights/script.js does not exist. Vercel sets
			    VITE_VERCEL_ENV for Vite projects; Web Analytics must be enabled in the Vercel project first. */}
			{import.meta.env.VITE_VERCEL_ENV === "production" ? <Analytics /> : null}
		</Suspense>
		</MotionConfig>
	);
}
