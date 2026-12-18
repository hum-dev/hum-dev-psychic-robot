import { useFrame } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, DepthOfField } from '@react-three/postprocessing'
import { useRef } from 'react'
import { Terrain, Grass, SpriteFlowers, LeafSprites, SpriteScale, Sky, Clouds, SUN, FOG } from './world/Landscape'
import { Pollen, DriftingPetals, LightRays } from './world/Atmosphere'
import Flowers from './flowers/Flowers'
import PhotoFlowers from './garden/PhotoFlowers'
import Butterflies from './creatures/Butterflies'
import Rabbits from './creatures/Rabbits'
import CameraDirector from './camera/CameraDirector'
import { windUniforms } from './shaders/wind'
import { live, useValley } from './store'
import { REEL, reel, tod, MOON } from './night/tod'
import { NightGrade } from './night/NightGrade'
import Fireflies from './night/Fireflies'
import NightFlowers from './night/NightFlowers'
import FireflyHearts from './night/FireflyHearts'
import DayNightFlowers from './night/DayNightFlowers'
import RealGrass from './night/RealGrass'
import { ReelDriver, ReelCamera, updateOverlay } from './night/Reel'
import * as THREE from 'three'

const QUALITY = {
  low: { flowers: 0.45, grass: 60000, sprites: 160000, leaves: 90000, butterflies: 14, shadows: 1024, dof: false },
  medium: { flowers: 0.7, grass: 100000, sprites: 260000, leaves: 160000, butterflies: 18, shadows: 2048, dof: false },
  high: { flowers: 1, grass: 140000, sprites: 380000, leaves: 240000, butterflies: 24, shadows: 2048, dof: true },
}

const DAY_SUN = SUN.clone()
const DAY_FOG = FOG.color.clone()
const NIGHT_FOG = new THREE.Color('#7a7f96')
const DAY_HEMISPHERE = new THREE.Color('#ffd9b4')
const NIGHT_HEMISPHERE = new THREE.Color('#7384bd')
const DAY_GROUND = new THREE.Color('#4f6a2a')
const NIGHT_GROUND = new THREE.Color('#1d2b48')

function Clock() {
  useFrame(({ scene }, dt) => {
    live.time = REEL ? 40 + reel.t : live.time + Math.min(dt, 0.05)   // reel mode: time comes from the frame number
    windUniforms.uTime.value = live.time
    if (REEL) {
      updateOverlay(reel.t)
    } else {
      const targetNight = useValley.getState().night ? 1 : 0
      tod.uNight.value = THREE.MathUtils.damp(tod.uNight.value, targetNight, 1.2, dt)
      tod.uDusk.value = 0
      if (targetNight) tod.uBloomT.value += dt
      else if (tod.uNight.value < 0.02) tod.uBloomT.value = 0
      SUN.copy(DAY_SUN).lerp(MOON, tod.uNight.value).normalize()
      FOG.color.copy(DAY_FOG).lerp(NIGHT_FOG, tod.uNight.value)
      if (scene.fog) scene.fog.color.copy(FOG.color)
    }
  }, -10)
  return null
}

const SUNSET_C = new THREE.Color('#ff7a4a'), MOON_C = new THREE.Color('#bcd0ff')
function Hemisphere() {
  const light = useRef()
  useFrame(() => {
    const n = tod.uNight.value
    light.current.color.copy(DAY_HEMISPHERE).lerp(NIGHT_HEMISPHERE, n)
    light.current.groundColor.copy(DAY_GROUND).lerp(NIGHT_GROUND, n)
    light.current.intensity = THREE.MathUtils.lerp(1.05, 0.38, n)
  })
  return <hemisphereLight ref={light} args={[DAY_HEMISPHERE, DAY_GROUND, 1.05]} />
}

/** warm sun whose shadow frustum follows the camera (rabbits and butterflies cast soft shadows) */
function Sun({ mapSize }) {
  const light = useRef()
  useFrame(({ camera }) => {
    const l = light.current
    if (!l) return
    l.target.position.set(camera.position.x, camera.position.y - 1, camera.position.z - 6)
    l.position.copy(l.target.position).addScaledVector(SUN, 40)
    l.target.updateMatrixWorld()
    const n = tod.uNight.value, d = tod.uDusk.value
    l.intensity = 2.3 * (1 - 0.35 * d) * (1 - 0.25 * n)
    l.color.set('#ffb877').lerp(SUNSET_C, d).lerp(MOON_C, n)
  })
  return (
    <directionalLight
      ref={light} intensity={2.3} color="#ffb877" castShadow
      shadow-mapSize={[mapSize, mapSize]} shadow-bias={-0.0004} shadow-normalBias={0.02}
      shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-camera-near={1} shadow-camera-far={90}
    />
  )
}

const FX = new URLSearchParams(window.location.search).get('fx') !== '0' // ?fx=0 turns off post effects (debugging)

export default function World({ quality = 'high' }) {
  const q = QUALITY[quality] || QUALITY.high
  return (
    <>
      <Clock />
      <SpriteScale />
      <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />
      <Hemisphere />
      <Sun mapSize={q.shadows} />
      <Sky />
      <Clouds />
      <Terrain />
      <Grass count={REEL ? Math.round(q.grass * 0.5) : q.grass} />
      {REEL && !location.search.includes('nog') && <RealGrass />}
      <LeafSprites count={q.leaves} />
      <SpriteFlowers count={q.sprites} />
      {/* hand-built 3D species are now a supporting cast; the photo library leads */}
      {!REEL && <Flowers density={q.flowers * 0.5} />}
      <PhotoFlowers quality={quality} />
      {!REEL && <Rabbits />}
      {!location.search.includes('nob') && <Butterflies count={q.butterflies} />}
      <Pollen />
      <DriftingPetals />
      <LightRays />
      {REEL ? <><ReelDriver /><ReelCamera /></> : <CameraDirector />}
      {REEL && <DayNightFlowers />}
      <NightFlowers />
      <Fireflies />
      {REEL && <FireflyHearts />}
      {FX && <EffectComposer multisampling={4}>
        {q.dof ? <DepthOfField worldFocusDistance={4.5} worldFocusRange={9} bokehScale={2.2} /> : <></>}
        <NightGrade />
        <Bloom mipmapBlur luminanceThreshold={0.82} luminanceSmoothing={0.25} intensity={0.45} radius={0.65} />
        <Vignette eskil={false} offset={0.35} darkness={0.42} />
      </EffectComposer>}
    </>
  )
}
