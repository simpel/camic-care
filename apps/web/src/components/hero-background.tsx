import { useState, useEffect, useRef, useMemo } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"

// Hardcoded approximations of --muted and --muted-foreground
const LIGHT = {
	muted: "#f5f2f0",    // oklch(0.96 0.002 17.2)
	mutedFg: "#f5f2f0",  // oklch(0.547 0.021 43.1)
}
const DARK = {
	muted: "#3a332e",    // oklch(0.268 0.011 36.5)
	mutedFg: "#3a332e",  // oklch(0.714 0.014 41.2)
}

function getThemeColors(dark: boolean) {
	const palette = dark ? DARK : LIGHT
	return {
		bg: new THREE.Color(palette.muted),
		fg: new THREE.Color(palette.mutedFg),
	}
}

// ── Gradient ground ────────────────────────────────────────────────────────

const groundVert = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const groundFrag = /* glsl */`
  uniform vec3 uInner;
  uniform vec3 uOuter;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    d = clamp(d, 0.0, 1.0);
    float a = 1.0 - smoothstep(0.35, 1.0, d);
    gl_FragColor = vec4(mix(uInner, uOuter, smoothstep(0.0, 1.0, d)), a);
  }
`

function Ground({ bg, fg }: { bg: THREE.Color; fg: THREE.Color }) {
	const inner = useMemo(() => bg.clone().lerp(fg, 0.18), [bg, fg])
	const mat = useMemo(() => new THREE.ShaderMaterial({
		vertexShader: groundVert,
		fragmentShader: groundFrag,
		uniforms: {
			uInner: { value: inner },
			uOuter: { value: bg.clone() },
		},
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
	}), [inner, bg])

	return (
		<mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
			<circleGeometry args={[7, 80]} />
			<primitive object={mat} attach="material" />
		</mesh>
	)
}

// ── Shapes ─────────────────────────────────────────────────────────────────

const CENTER = new THREE.Vector3(3.5, 0.75, 1.9)

function Shapes({ color }: { color: THREE.Color }) {
	return (
		<group position={[3.4, 0, 1.6]}>
			<mesh position={[-1.2, 0.90, 0.2]}>
				<sphereGeometry args={[0.70, 64, 64]} />
				<meshStandardMaterial color={color} />
			</mesh>

			<mesh position={[1.3, 0.60, -0.4]} rotation={[0, 0.4, 0]}>
				<boxGeometry args={[1.2, 1.2, 1.2]} />
				<meshStandardMaterial color={color} />
			</mesh>

			<mesh position={[0.2, 0.82, 1.3]}>
				<coneGeometry args={[0.72, 1.65, 48]} />
				<meshStandardMaterial color={color} />
			</mesh>
		</group>
	)
}

// ── Camera orbit ───────────────────────────────────────────────────────────

// Fraction of the canvas to shift the subject toward the bottom-right.
// 0 = centered, higher = further toward that corner. Tweak to taste.
const SCREEN_OFFSET_X = 0.1
const SCREEN_OFFSET_Y = 0.1

function CameraRig() {
	const { size } = useThree()

	useFrame(({ camera, clock }) => {
		const t = clock.getElapsedTime()
		const angle = t * 0.02
		const radius = 6.5
		camera.position.set(
			CENTER.x + Math.sin(angle) * radius,
			CENTER.y + 0.6,
			CENTER.z + Math.cos(angle) * radius,
		)
		camera.lookAt(CENTER.x, CENTER.y + 0.2, CENTER.z)

		if (camera instanceof THREE.PerspectiveCamera) {
			const shiftX = size.width * SCREEN_OFFSET_X
			const shiftY = size.height * SCREEN_OFFSET_Y

			// Negative offsets slide the visible window up/left within the
			// virtual full frame, which makes the subject appear shifted
			// toward the bottom-right of the actual canvas.
			camera.setViewOffset(
				size.width, size.height,   // full virtual frame
				-shiftX, -shiftY,          // offset of the visible window
				size.width, size.height,   // visible window size (= canvas)
			)
			camera.updateProjectionMatrix()
		}
	})

	return null
}

// ── Animated light ─────────────────────────────────────────────────────────

// ── Animated light ─────────────────────────────────────────────────────────

function MovingLight() {
	const ref = useRef<THREE.PointLight>(null!)
	useFrame(({ clock }) => {
		const t = clock.getElapsedTime()
		ref.current.position.set(
			2.5 + Math.sin(t * 0.18) * 3.5,
			2.8 + Math.cos(t * 0.13) * 1.8,
			3.0 + Math.sin(t * 0.10) * 2.0,
		)
	})
	return <pointLight ref={ref} intensity={6} decay={0} />
}

// ── Scene ──────────────────────────────────────────────────────────────────

// ── Scene ──────────────────────────────────────────────────────────────────

function Scene({ dark }: { dark: boolean }) {
	const { bg, fg } = useMemo(() => getThemeColors(dark), [dark])
	const bgHex = useMemo(() => `#${bg.getHexString()}`, [bg])

	return (
		<>
			<color attach="background" args={[bgHex]} />
			<ambientLight intensity={1.1} />
			<hemisphereLight args={[bgHex, fg.getHexString ? `#${fg.getHexString()}` : bgHex, 0.6]} />
			<MovingLight />
			<CameraRig />
			<Ground bg={bg} fg={fg} />
			<Shapes color={fg} />
		</>
	)
}

// ── Export ─────────────────────────────────────────────────────────────────

export function HeroBackground() {
	const [mounted, setMounted] = useState(false)
	const [dark, setDark] = useState(false)

	useEffect(() => {
		setDark(document.documentElement.classList.contains("dark"))
		setMounted(true)

		const observer = new MutationObserver(() => {
			setDark(document.documentElement.classList.contains("dark"))
		})
		observer.observe(document.documentElement, { attributeFilter: ["class"] })
		return () => observer.disconnect()
	}, [])

	if (!mounted) return null

	return (
		<div
			aria-hidden="true"
			style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0 }}
		>
			<Canvas
				camera={{ fov: 30 }}
				dpr={[1, 1.5]}
				style={{ width: "100%", height: "100%", display: "block" }}
			>
				<Scene dark={dark} />
			</Canvas>
		</div>
	)
}
