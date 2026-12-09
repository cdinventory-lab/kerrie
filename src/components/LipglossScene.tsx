import { Suspense } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, Sparkles } from '@react-three/drei'
import { Bottle } from './Bottle'

function GroundShadow() {
  const { viewport } = useThree()
  const isMobile = viewport.width < 5.5
  return (
    <ContactShadows
      position={isMobile ? [0, 0.02, 0] : [1.75, -1.8, 0]}
      opacity={0.3}
      scale={isMobile ? 5 : 9}
      blur={2.6}
      far={3}
      resolution={512}
      color="#16303c"
    />
  )
}

export function LipglossScene({
  progressRef,
  shadeRef,
}: {
  progressRef: { current: number }
  /** 0..3 continuous shade chapter, synced to the section in view. */
  shadeRef?: { current: number }
}) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.1, 7.2], fov: 38 }}
      gl={{ antialias: true, alpha: true }}
      style={{ background: 'transparent' }}
    >
      <ambientLight intensity={0.45} />
      <directionalLight position={[5, 8, 5]} intensity={1.5} />
      <directionalLight position={[-6, 2, -4]} intensity={0.5} color="#ffd9e8" />
      <directionalLight position={[0, -3, 6]} intensity={0.35} color="#fff3e0" />

      <Suspense fallback={null}>
        <Bottle progressRef={progressRef} shadeRef={shadeRef} />
        {/* studio softboxes — rendered locally, no network fetch */}
        <Environment resolution={256}>
          <group rotation={[-Math.PI / 3, 0, 0]}>
            <Lightformer form="circle" intensity={4} position={[0, 5, -9]} scale={2} />
            <Lightformer intensity={2} rotation-y={Math.PI / 2} position={[-5, 1, -1]} scale={[20, 0.5, 1]} />
            <Lightformer intensity={2} rotation-y={-Math.PI / 2} position={[10, 1, 0]} scale={[20, 1, 1]} />
            <Lightformer intensity={2} rotation-x={Math.PI / 2} position={[0, 5, 0]} scale={[20, 1, 1]} />
          </group>
        </Environment>
      </Suspense>

      <Sparkles count={70} scale={[11, 6, 4]} position={[0, 0.4, -1]} size={3} speed={0.35} opacity={0.45} color="#ffffff" />
      <GroundShadow />
    </Canvas>
  )
}
