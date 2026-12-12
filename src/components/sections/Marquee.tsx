import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../lib/motionPreference";

/**
 * The closing band above Contact: Nicole's name in outlined Cormorant. It glides in once
 * when it scrolls into view, then rests, so Contact below it has the screen to itself.
 * "Let's build something real" lives in Contact's heading, so it is not repeated here.
 * Decorative (aria-hidden); with Pause motion or the OS setting it is simply still (D19).
 */
export function Marquee() {
	const reduced = useReducedMotion();
	const bandRef = useRef<HTMLElement>(null);
	const [played, setPlayed] = useState(false);

	useEffect(() => {
		const band = bandRef.current;
		if (!band || played || reduced) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) {
					setPlayed(true);
					observer.disconnect();
				}
			},
			{ threshold: 0.4 },
		);
		observer.observe(band);
		return () => observer.disconnect();
	}, [played, reduced]);

	const state = reduced ? "still" : played ? "glide" : "waiting";

	return (
		<section ref={bandRef} aria-hidden="true" data-a11y-decorative data-chapter="5" className="closing-marquee overflow-hidden py-8 md:py-12">
			{/* Centered over Contact; the star stays on the surname's line when the name wraps on small phones. */}
			<div className="closing-marquee__track px-6 text-center md:px-12" data-state={state}>
				<span className="closing-marquee__text">
					Nicole{" "}
					<span className="whitespace-nowrap">
						Rodriguez <span className="closing-marquee__star">✦</span>
					</span>
				</span>
			</div>
		</section>
	);
}
