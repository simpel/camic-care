"use client";

import * as React from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { cn } from "@repo/ui/shadcn/lib/utils";

gsap.registerPlugin(useGSAP);

type Body = {
	el: HTMLDivElement;
	x: number;
	y: number;
};

// No blob carries its own hue. Each is an opaque white-to-gray gradient (so
// the animated --gx/--gy center still reads), and its color entirely comes
// from how its blend mode reacts to whatever is behind it — invert, punch
// contrast, or lighten. Cycled per index so neighbors don't all react the
// same way.
const BLEND_MODES = ["difference", "exclusion", "overlay", "color-dodge"] as const;

function blendModeFor(index: number) {
	return BLEND_MODES[index % BLEND_MODES.length]!;
}

function fillFor() {
	return "radial-gradient(circle at var(--gx) var(--gy), white 0%, #9a9a9a 100%)";
}

// Fraction of the container's smaller side each blob's diameter should be.
// The largest blob in the set is 80% of min(width, height); the rest are
// scaled down relative to it.
const SIZE_FRACTIONS = [0.8, 0.45, 0.28, 0.2];

function sizeFor(index: number) {
	return SIZE_FRACTIONS[index % SIZE_FRACTIONS.length]!;
}

// Orbit radius (fraction of the container's smaller side) and angular speed
// (radians/sec) for each non-planet blob — later blobs orbit wider and faster,
// like moons further from the planet they circle.
const ORBIT_RADII = [0.3, 0.42, 0.52];
const ORBIT_SPEEDS = [0.015, 0.022, 0.03];

function orbitRadiusFor(index: number) {
	return ORBIT_RADII[index % ORBIT_RADII.length]!;
}

function orbitSpeedFor(index: number) {
	return ORBIT_SPEEDS[index % ORBIT_SPEEDS.length]!;
}

// One planet + its orbiting moons, bouncing around the shared container as a
// single cluster. Each group gets its own randomized home point so multiple
// groups in the same header don't pile on top of each other.
function BlobGroup({ blobCount, primaryAccent }: { blobCount: number; primaryAccent: boolean }) {
	const containerRef = React.useRef<HTMLDivElement>(null);
	const groupRef = React.useRef<HTMLDivElement>(null);
	const blobRefs = React.useRef<(HTMLDivElement | null)[]>([]);

	useGSAP(() => {
		const container = containerRef.current;
		const group = groupRef.current;
		if (!container || !group) return;

		const { width, height } = container.getBoundingClientRect();
		const minDim = Math.min(width, height);
		// Each group gets its own pace so multiple groups on one page don't all
		// drift/orbit in lockstep.
		const groupSpeedFactor = gsap.utils.random(0.6, 1.6);
		const bodies: Body[] = blobRefs.current
			.filter((el): el is HTMLDivElement => el !== null)
			.map((el, i) => {
				const x = gsap.utils.random(width * 0.2, width * 0.8);
				const y = gsap.utils.random(height * 0.2, height * 0.8);
				const isPrimaryBlob = primaryAccent && i === blobCount - 1;
				// The primary-colored blob reads as a small accent, not a shape —
				// cap it at 10% of the container's smaller side regardless of what
				// SIZE_FRACTIONS would otherwise give the smallest slot.
				const size = isPrimaryBlob ? Math.min(minDim * sizeFor(i), minDim * 0.1) : minDim * sizeFor(i);
				gsap.set(el, { x, y, xPercent: -50, yPercent: -50, width: size, height: size });
				return { el, x, y };
			});

		const tweens: gsap.core.Tween[] = [];

		// The whole cluster also drifts as one, bouncing off the container edges
		// like a ball — velocity flips sign the moment the group's center
		// actually reaches the container's edge. Only the group has edge
		// detection; individual blobs (including the planet) never bounce
		// on their own.
		const groupBoundX = width / 2;
		const groupBoundY = height / 2;
		const groupPos = { x: 0, y: 0 };
		const groupVel = {
			x: gsap.utils.random(0.7, 1.5) * groupSpeedFactor * (Math.random() < 0.5 ? -1 : 1),
			y: gsap.utils.random(0.7, 1.5) * groupSpeedFactor * (Math.random() < 0.5 ? -1 : 1),
		};
		const groupTick = (_time: number, deltaMs: number) => {
			const dt = deltaMs / 1000;
			groupPos.x += groupVel.x * dt;
			groupPos.y += groupVel.y * dt;
			if (groupPos.x > groupBoundX || groupPos.x < -groupBoundX) {
				groupPos.x = gsap.utils.clamp(-groupBoundX, groupBoundX, groupPos.x);
				groupVel.x *= -1;
			}
			if (groupPos.y > groupBoundY || groupPos.y < -groupBoundY) {
				groupPos.y = gsap.utils.clamp(-groupBoundY, groupBoundY, groupPos.y);
				groupVel.y *= -1;
			}
			gsap.set(group, { x: groupPos.x, y: groupPos.y });
		};
		gsap.ticker.add(groupTick);

		// Shape morph — the "blob" wobble, independent per body.
		for (const body of bodies) {
			gsap.set(body.el, { "--gx": "35%", "--gy": "35%" });
			tweens.push(
				gsap.to(body.el, {
					"--gx": () => `${gsap.utils.random(20, 80)}%`,
					"--gy": () => `${gsap.utils.random(20, 80)}%`,
					duration: gsap.utils.random(9, 15),
					repeat: -1,
					yoyo: true,
					ease: "sine.inOut",
				})
			);
			tweens.push(
				gsap.to(body.el, {
					borderRadius: () =>
						`${gsap.utils.random(5, 95)}% ${gsap.utils.random(5, 95)}% ${gsap.utils.random(5, 95)}% ${gsap.utils.random(5, 95)}% / ${gsap.utils.random(5, 95)}% ${gsap.utils.random(5, 95)}% ${gsap.utils.random(5, 95)}% ${gsap.utils.random(5, 95)}%`,
					duration: gsap.utils.random(6, 10),
					repeat: -1,
					yoyo: true,
					ease: "sine.inOut",
				})
			);
			// Independent X/Y stretch — a uniform scale keeps it a circle, this is
			// what pulls it into a bean/kidney silhouette.
			tweens.push(
				gsap.to(body.el, {
					scaleX: gsap.utils.random(0.7, 1.35),
					duration: gsap.utils.random(6, 11),
					repeat: -1,
					yoyo: true,
					ease: "sine.inOut",
				})
			);
			tweens.push(
				gsap.to(body.el, {
					scaleY: gsap.utils.random(0.7, 1.35),
					duration: gsap.utils.random(7, 12),
					repeat: -1,
					yoyo: true,
					ease: "sine.inOut",
				})
			);
			tweens.push(
				gsap.to(body.el, {
					rotation: "+=360",
					duration: gsap.utils.random(180, 300),
					repeat: -1,
					ease: "none",
				})
			);
		}

		// Body 0 is the planet and stays put at the container's center; every
		// other body orbits around it like a moon — wider radius and faster
		// angular speed the further out (higher index) it is.
		const planet = bodies[0];
		const centerX = width / 2;
		const centerY = height / 2;
		// A small fixed offset off dead-center, per planet/orbit, so the
		// cluster doesn't look mechanically centered.
		const planetOffsetX = gsap.utils.random(-minDim * 0.08, minDim * 0.08);
		const planetOffsetY = gsap.utils.random(-minDim * 0.08, minDim * 0.08);
		if (planet) {
			planet.x = centerX + planetOffsetX;
			planet.y = centerY + planetOffsetY;
			gsap.set(planet.el, { x: planet.x, y: planet.y });
		}

		const orbitAngles = bodies.map(() => gsap.utils.random(0, Math.PI * 2));
		const orbitCenterOffsets = bodies.map(() => ({
			x: gsap.utils.random(-minDim * 0.06, minDim * 0.06),
			y: gsap.utils.random(-minDim * 0.06, minDim * 0.06),
		}));
		const orbitTick = (_time: number, deltaMs: number) => {
			const dt = deltaMs / 1000;
			for (let i = 1; i < bodies.length; i++) {
				const body = bodies[i]!;
				const radius = minDim * orbitRadiusFor(i - 1);
				const offset = orbitCenterOffsets[i]!;
				orbitAngles[i] = (orbitAngles[i] ?? 0) + orbitSpeedFor(i - 1) * groupSpeedFactor * dt;
				const angle = orbitAngles[i]!;
				body.x = centerX + offset.x + Math.cos(angle) * radius;
				body.y = centerY + offset.y + Math.sin(angle) * radius;
				gsap.set(body.el, { x: body.x, y: body.y });
			}
		};
		gsap.ticker.add(orbitTick);

		return () => {
			gsap.ticker.remove(groupTick);
			gsap.ticker.remove(orbitTick);
			for (const tween of tweens) tween.kill();
		};
	}, { scope: containerRef, dependencies: [blobCount, primaryAccent] });

	blobRefs.current = [];

	return (
		<div ref={containerRef} className="absolute inset-0">
			<div
				ref={groupRef}
				className="absolute inset-0 will-change-transform"
				style={{ filter: "url(#gradient-blob-goo)" }}
			>
				{Array.from({ length: blobCount }).map((_, i) => {
					// The smallest blob (last index — SIZE_FRACTIONS descends) is the
					// one that can carry the brand's primary color instead of
					// reacting to whatever's behind it.
					const isSmallest = i === blobCount - 1;
					const isPrimary = isSmallest && primaryAccent;
					return (
						<div
							key={i}
							ref={(el) => {
								blobRefs.current[i] = el;
							}}
							className="absolute left-0 top-0 rounded-full will-change-transform"
							style={{
								background: isPrimary
									? "radial-gradient(circle at var(--gx) var(--gy), var(--primary) 0%, color-mix(in oklab, var(--primary) 60%, black) 100%)"
									: fillFor(),
								mixBlendMode: isPrimary ? "normal" : blendModeFor(i),
							}}
						/>
					);
				})}
			</div>
		</div>
	);
}

function GradientBlob({
	className,
	groupCount = 3,
	minBlobsPerGroup = 2,
	maxBlobsPerGroup = 4,
}: {
	className?: string;
	groupCount?: number;
	minBlobsPerGroup?: number;
	maxBlobsPerGroup?: number;
}) {
	// Randomization must happen client-side only (post-mount) — doing it during
	// render via useMemo picks different values on the server vs. the client
	// hydration pass and causes a hydration mismatch.
	const [randomized, setRandomized] = React.useState<{
		blobCounts: number[];
		primaryAccents: boolean[];
	} | null>(null);

	React.useEffect(() => {
		setRandomized({
			blobCounts: Array.from({ length: groupCount }, () =>
				Math.floor(gsap.utils.random(minBlobsPerGroup, maxBlobsPerGroup + 1))
			),
			// Only some groups' smallest blob carries the primary brand color —
			// not all of them, so it reads as an accent rather than the norm.
			primaryAccents: Array.from({ length: groupCount }, () => Math.random() < 0.5),
		});
	}, [groupCount, minBlobsPerGroup, maxBlobsPerGroup]);

	if (!randomized) {
		return (
			<div
				data-slot="gradient-blob"
				aria-hidden="true"
				className={cn("absolute inset-0 overflow-hidden bg-transparent", className)}
			/>
		);
	}

	const { blobCounts, primaryAccents } = randomized;

	return (
		<div
			data-slot="gradient-blob"
			aria-hidden="true"
			className={cn("absolute inset-0 overflow-hidden bg-transparent", className)}
		>
			<svg className="absolute h-0 w-0" aria-hidden="true">
				<defs>
					{/* Blurs the blobs together then snaps the blur back to hard edges via
					contrast — the classic metaball/liquid-merge trick. */}
					<filter id="gradient-blob-goo" x="-50%" y="-50%" width="200%" height="200%">
						<feGaussianBlur in="SourceGraphic" stdDeviation="18" result="blurred" />
						<feColorMatrix
							in="blurred"
							type="matrix"
							values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6"
							result="merged"
						/>
						{/* A soft blur pass after the contrast snap keeps the merged edges
						blurred instead of hard-cut. */}
						<feGaussianBlur in="merged" stdDeviation="10" />
					</filter>
					{/* Procedural noise, compressed to a narrow band around mid-gray so it
					reads as film grain once blended with `overlay` rather than static. */}
					<filter id="gradient-blob-grain">
						<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
						<feColorMatrix
							type="matrix"
							values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.2 0.2 0.2 0 0"
						/>
					</filter>
				</defs>
			</svg>
			{blobCounts.map((count, i) => (
				<BlobGroup key={i} blobCount={count} primaryAccent={primaryAccents[i]!} />
			))}
			<div
				className="absolute inset-0 mix-blend-overlay"
				style={{ filter: "url(#gradient-blob-grain)" }}
			/>
		</div>
	);
}

export { GradientBlob };
