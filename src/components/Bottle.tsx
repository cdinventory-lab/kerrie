import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SHADES } from '../lib/shades'

/* ------------------------------------------------------------------ */
/*  Label texture — KR, KERRIE+ and SINCE 2026 drawn on canvas */
/* ------------------------------------------------------------------ */
function useLabelTexture(aspect: number) {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null)

  useEffect(() => {
    let cancelled = false

    const draw = () => {
      const H = 1024
      const W = Math.round(H * aspect)
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#143c4b'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const drawLogo = (cx: number) => {
        ctx.save()
        // KR script monogram
        ctx.font = '230px "Pinyon Script", cursive'
        ctx.fillText('KR', cx, 440)

        // KERRIE+
        ctx.font = '600 40px "Manrope", sans-serif'
        try {
          ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '16px'
        } catch {
          /* older browsers: fall back to spaced string */
        }
        ctx.fillText('KERRIE+', cx + 8, 588)

        // SINCE 2026
        ctx.font = '500 24px "Manrope", sans-serif'
        try {
          ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '10px'
        } catch {
          /* noop */
        }
        ctx.fillText('SINCE 2026', cx + 5, 642)
        ctx.restore()
      }

      // branding on both sides of the tube
      drawLogo(W * 0.25)
      drawLogo(W * 0.75)

      const t = new THREE.CanvasTexture(canvas)
      t.anisotropy = 8
      t.colorSpace = THREE.SRGBColorSpace
      if (!cancelled) setTex(t)
    }

    if (document.fonts?.ready) {
      document.fonts.ready.then(draw)
    } else {
      draw()
    }
    return () => {
      cancelled = true
    }
  }, [aspect])

  return tex
}

/* ------------------------------------------------------------------ */
/*  Droplet field — floating gloss beads around the bottle             */
/* ------------------------------------------------------------------ */
interface Droplet {
  pos: [number, number, number]
  scale: number
  phase: number
  speed: number
}

function useDroplets(): Droplet[] {
  return useMemo(() => {
    const arr: Droplet[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.45
      const r = 1.2 + (((i * 37) % 10) / 10) * 1.0
      const y = -1.35 + (((i * 53) % 10) / 10) * 3.4
      const s = 0.045 + (((i * 29) % 10) / 10) * 0.1
      arr.push({
        pos: [Math.cos(a) * r, y, Math.sin(a) * r],
        scale: s,
        phase: i * 1.7,
        speed: 0.5 + (i % 4) * 0.18,
      })
    }
    return arr
  }, [])
}

/* ------------------------------------------------------------------ */
/*  The bottle                                                         */
/* ------------------------------------------------------------------ */
export function Bottle({
  progressRef,
  shadeRef,
}: {
  progressRef: { current: number }
  /** 0..3 continuous shade chapter, synced to the section in view. */
  shadeRef?: { current: number }
}) {
  const group = useRef<THREE.Group>(null!)
  const liquidMat = useRef<THREE.MeshPhysicalMaterial>(null!)
  const domeMat = useRef<THREE.MeshPhysicalMaterial>(null!)
  const dropMats = useRef<(THREE.MeshPhysicalMaterial | null)[]>([])
  const dropMeshes = useRef<(THREE.Mesh | null)[]>([])
  /* brand label: aspect = circumference / height of the label band */
  const labelTex = useLabelTexture((2 * Math.PI * 0.458) / 1.6)
  const droplets = useDroplets()
  const { viewport } = useThree()
  const pointer = useRef({ x: 0, y: 0 })

  /* the canvas is click-through, so listen on window for the parallax */
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1
      pointer.current.y = -(event.clientY / window.innerHeight) * 2 + 1
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  const shadeColors = useMemo(() => SHADES.map((s) => new THREE.Color(s.color)), [])
  const tmpColor = useMemo(() => new THREE.Color(), [])

  const smooth = useRef({ rot: 0, tiltX: 0, tiltZ: 0, x: 0, y: 0, s: 1 })

  /* Lathe profiles — tall cream cap, frosted tube with a soft base */
  const capPoints = useMemo(
    () =>
      [
        [0.0, 0.0],
        [0.39, 0.0],
        [0.45, 0.05],
        [0.455, 0.13],
        [0.455, 1.26],
        [0.44, 1.35],
        [0.36, 1.41],
        [0.0, 1.42],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    []
  )

  const glassPoints = useMemo(
    () =>
      [
        [0.0, 0.03],
        [0.33, 0.03],
        [0.41, 0.07],
        [0.44, 0.17],
        [0.45, 0.32],
        [0.45, 2.02],
        [0.435, 2.09],
        [0.0, 2.09],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    []
  )

  useFrame((state, dt) => {
    const p = progressRef.current
    const s = smooth.current
    const t = state.clock.elapsedTime

    /* --- scroll drives the revolution: 4 full turns across the page --- */
    const targetRot = p * Math.PI * 8
    s.rot = THREE.MathUtils.damp(s.rot, targetRot, 3.2, dt)

    /* --- colour follows the shade paragraph in view, not raw page progress --- */
    const ct = THREE.MathUtils.clamp(shadeRef?.current ?? p * 3, 0, 3)
    const i = Math.min(Math.floor(ct), 2)
    const f = ct - i
    const sf = f * f * (3 - 2 * f)
    tmpColor.lerpColors(shadeColors[i], shadeColors[i + 1], sf)

    if (liquidMat.current) {
      liquidMat.current.color.copy(tmpColor)
      liquidMat.current.emissive.copy(tmpColor).multiplyScalar(0.14)
    }
    if (domeMat.current) {
      domeMat.current.color.copy(tmpColor)
      domeMat.current.emissive.copy(tmpColor).multiplyScalar(0.14)
    }
    dropMats.current.forEach((m) => m?.color.copy(tmpColor))

    /* --- responsive placement --- */
    const isMobile = viewport.width < 5.5
    const targetX = isMobile ? 0 : 1.75
    const targetY = isMobile ? 1.18 : -0.02
    const targetScale = isMobile ? 0.62 : 0.98
    s.x = THREE.MathUtils.damp(s.x, targetX, 4, dt)
    s.y = THREE.MathUtils.damp(s.y, targetY, 4, dt)
    s.s = THREE.MathUtils.damp(s.s, targetScale, 4, dt)

    /* --- mouse parallax tilt --- */
    s.tiltX = THREE.MathUtils.damp(s.tiltX, pointer.current.y * 0.14, 3, dt)
    s.tiltZ = THREE.MathUtils.damp(s.tiltZ, pointer.current.x * -0.1, 3, dt)

    group.current.rotation.y = s.rot
    group.current.rotation.x = Math.sin(p * Math.PI * 4) * 0.05 + s.tiltX
    group.current.rotation.z = s.tiltZ
    group.current.position.set(s.x, s.y + Math.sin(t * 1.1) * 0.06, 0)
    group.current.scale.setScalar(s.s)

    /* --- droplet bobbing --- */
    dropMeshes.current.forEach((mesh, idx) => {
      if (!mesh) return
      const d = droplets[idx]
      mesh.position.y = d.pos[1] + Math.sin(t * d.speed + d.phase) * 0.09
      mesh.rotation.y = t * 0.4 + d.phase
    })
  })

  return (
    <group ref={group}>
      {/* bottle body, centred on origin */}
      <group position={[0, -1.76, 0]}>
        {/* frosted glass */}
        <mesh>
          <latheGeometry args={[glassPoints, 72]} />
          <meshPhysicalMaterial
            color="#ffffff"
            transmission={0.92}
            thickness={0.65}
            roughness={0.34}
            ior={1.45}
            clearcoat={0.5}
            clearcoatRoughness={0.4}
            specularIntensity={1}
          />
        </mesh>

        {/* liquid gloss inside */}
        <mesh position={[0, 1.0, 0]}>
          <cylinderGeometry args={[0.385, 0.385, 1.86, 48]} />
          <meshPhysicalMaterial
            ref={liquidMat}
            color={SHADES[0].color}
            roughness={0.12}
            clearcoat={1}
            clearcoatRoughness={0.08}
          />
        </mesh>
        {/* liquid surface dome */}
        <mesh position={[0, 1.93, 0]} scale={[1, 0.28, 1]}>
          <sphereGeometry args={[0.385, 48, 24]} />
          <meshPhysicalMaterial
            ref={domeMat}
            color={SHADES[0].color}
            roughness={0.08}
            clearcoat={1}
            clearcoatRoughness={0.05}
          />
        </mesh>

        {/* The seam sits on the side so the KR mark initially faces forward. */}
        {labelTex && (
          <mesh position={[0, 1.03, 0]} renderOrder={3}>
            <cylinderGeometry args={[0.458, 0.458, 1.6, 96, 1, true, -Math.PI / 2]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* cream cap */}
        <mesh position={[0, 2.09, 0]}>
          <latheGeometry args={[capPoints, 72]} />
          <meshPhysicalMaterial color="#f3ebdd" roughness={0.42} clearcoat={0.35} clearcoatRoughness={0.5} />
        </mesh>
      </group>

      {/* floating gloss droplets */}
      {droplets.map((d, i) => (
        <mesh
          key={i}
          position={d.pos}
          scale={d.scale}
          ref={(m) => {
            dropMeshes.current[i] = m
          }}
        >
          <sphereGeometry args={[1, 24, 24]} />
          <meshPhysicalMaterial
            ref={(m) => {
              dropMats.current[i] = m
            }}
            color={SHADES[0].color}
            roughness={0.08}
            clearcoat={1}
            clearcoatRoughness={0.05}
          />
        </mesh>
      ))}
    </group>
  )
}
