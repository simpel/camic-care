import { useState, useEffect, useRef, useMemo } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"

// Hardcoded approximations of --muted and --muted-foreground
const LIGHT = {
  muted: "#f5f2f0",    // oklch(0.96 0.002 17.2)
  mutedFg: "#887f76",  // oklch(0.547 0.021 43.1)
  shadow: "#a09890",
}
const DARK = {
  muted: "#3a332e",    // oklch(0.268 0.011 36.5)
  mutedFg: "#b4aaa0",  // oklch(0.714 0.014 41.2)
  shadow: "#141010",
}

function getThemeColors(dark: boolean) {
  const p = dark ? DARK : LIGHT
  return {
    bg: new THREE.Color(p.muted),
    fg: new THREE.Color(p.mutedFg),
    shadow: new THREE.Color(p.shadow),
  }
}

// ── Shared radial-fade vertex shader ──────────────────────────────────────

const radialVert = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// ── Gradient ground ────────────────────────────────────────────────────────

const groundFrag = /* glsl */`
  uniform vec3 uInner;
  uniform vec3 uOuter;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    d = clamp(d, 0.0, 1.0);
    float a = 1.0 - smoothstep(0.5, 1.0, d);
    gl_FragColor = vec4(mix(uInner, uOuter, smoothstep(0.0, 1.0, d)), a);
  }
`

function Ground({ bg, fg }: { bg: THREE.Color; fg: THREE.Color }) {
  const inner = useMemo(() => bg.clone().lerp(fg, 0.28), [bg, fg])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: radialVert,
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
    <group>
      {/* gradient surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[7, 80]} />
        <primitive object={mat} attach="material" />
      </mesh>

      {/* shadow-catching plane — transparent everywhere except where shadows fall */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]} receiveShadow>
        <circleGeometry args={[7, 80]} />
        <shadowMaterial opacity={0.18} />
      </mesh>
    </group>
  )
}

// ── Contact shadow blobs ───────────────────────────────────────────────────

const shadowFrag = /* glsl */`
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.0, 1.0, d)) * uOpacity;
    gl_FragColor = vec4(uColor, a);
  }
`

function ShadowBlob({
  position,
  radius,
  color,
  opacity = 0.55,
}: {
  position: [number, number, number]
  radius: number
  color: THREE.Color
  opacity?: number
}) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: radialVert,
    fragmentShader: shadowFrag,
    uniforms: {
      uColor: { value: color },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), [color, opacity])

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 48]} />
      <primitive object={mat} attach="material" />
    </mesh>
  )
}

// ── Shapes ─────────────────────────────────────────────────────────────────

const CENTER = new THREE.Vector3(3.5, 0.75, 1.9)

const SPHERE_POS: [number, number, number] = [-1.05, 0.70,  0.15]
const BOX_POS: [number, number, number]    = [ 0.95, 0.60, -0.35]
const CONE_POS: [number, number, number]   = [ 0.10, 0.825, 1.05]

function Shapes({ color, shadow }: { color: THREE.Color; shadow: THREE.Color }) {
  return (
    <group position={[3.4, 0, 1.6]}>
      {/* soft contact shadow blobs — ambient occlusion stand-in */}
      <ShadowBlob position={[SPHERE_POS[0], 0.005, SPHERE_POS[2]]} radius={0.65} color={shadow} opacity={0.28} />
      <ShadowBlob position={[BOX_POS[0],    0.005, BOX_POS[2]]}    radius={0.75} color={shadow} opacity={0.30} />
      <ShadowBlob position={[CONE_POS[0],   0.005, CONE_POS[2]]}   radius={0.62} color={shadow} opacity={0.25} />

      <mesh position={SPHERE_POS} castShadow receiveShadow>
        <sphereGeometry args={[0.70, 64, 64]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.08} />
      </mesh>

      <mesh position={BOX_POS} rotation={[0, 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.2, 1.2, 1.2]} />
        <meshStandardMaterial color={color} roughness={0.50} metalness={0.08} />
      </mesh>

      <mesh position={CONE_POS} castShadow receiveShadow>
        <coneGeometry args={[0.72, 1.65, 48]} />
        <meshStandardMaterial color={color} roughness={0.42} metalness={0.08} />
      </mesh>
    </group>
  )
}

// ── Lights ─────────────────────────────────────────────────────────────────

// Primary directional light — casts hard shadows from above-left
function MainLight() {
  const lightRef = useRef<THREE.DirectionalLight>(null!)
  const { scene } = useThree()

  useEffect(() => {
    const light = lightRef.current
    light.target.position.set(3.5, 0, 1.9)
    scene.add(light.target)
    return () => { scene.remove(light.target) }
  }, [scene])

  return (
    <directionalLight
      ref={lightRef}
      position={[0, 9, 7]}
      intensity={2.2}
      castShadow
      shadow-mapSize-width={512}
      shadow-mapSize-height={512}
      shadow-camera-near={1}
      shadow-camera-far={28}
      shadow-camera-left={-5}
      shadow-camera-right={9}
      shadow-camera-top={7}
      shadow-camera-bottom={-3}
      shadow-bias={-0.001}
      shadow-radius={20}
      shadow-blurSamples={32}
    />
  )
}

// Slow-moving warm fill — gives subtle moving highlights, no shadows
function FillLight() {
  const ref = useRef<THREE.PointLight>(null!)
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    ref.current.position.set(
      2.5 + Math.sin(t * 0.18) * 3.5,
      2.8 + Math.cos(t * 0.13) * 1.8,
      3.0 + Math.sin(t * 0.10) * 2.0,
    )
  })
  return <pointLight ref={ref} intensity={3} decay={0} color="#ffe8d0" />
}

// ── Camera orbit ───────────────────────────────────────────────────────────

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
      camera.setViewOffset(
        size.width, size.height,
        -shiftX, -shiftY,
        size.width, size.height,
      )
      camera.updateProjectionMatrix()
    }
  })

  return null
}

// ── Scene ──────────────────────────────────────────────────────────────────

function Scene({ dark }: { dark: boolean }) {
  const { bg, fg, shadow } = useMemo(() => getThemeColors(dark), [dark])
  const bgHex = useMemo(() => `#${bg.getHexString()}`, [bg])

  return (
    <>
      <color attach="background" args={[bgHex]} />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={[bgHex, `#${fg.getHexString()}`, 0.5]} />
      <MainLight />
      <FillLight />
      <CameraRig />
      <Ground bg={bg} fg={fg} />
      <Shapes color={fg} shadow={shadow} />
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
        shadows={{ type: THREE.PCFSoftShadowMap }}
        camera={{ fov: 30 }}
        dpr={[1, 1.5]}
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        <Scene dark={dark} />
      </Canvas>
    </div>
  )
}
