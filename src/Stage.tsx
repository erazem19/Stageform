import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { frontBar, stageBar, families, rig, type Fixture } from './fixtures'
import Beam from './Beam'
import { lightModel, type Look, type Setting } from './lighting'

// Generate the plank grain and edge shading once, in deck coordinates.
function makeDeck() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  let seed = 12
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let y = 0; y < 1024; y += 24) {
    for (let x = -random() * 400; x < canvas.width;) {
      const length = 230 + random() * 350
      ctx.fillStyle = `hsl(${29 + random() * 5} 49% ${45 + random() * 8}%)`
      ctx.fillRect(x, y, length + 1, 25)
      for (let i = 0; i < 75; i++) {
        ctx.fillStyle = random() > 0.5 ? '#39130016' : '#ffebbd1c'
        ctx.fillRect(x + random() * (length - 120), y + random() * 24, 10 + random() * 110, random())
      }
      ctx.fillStyle = '#38180555'
      ctx.fillRect(x, y, length, 1.4)
      ctx.fillRect(x, y, 1, 24)
      x += length
    }
  }
  const shade = ctx.createLinearGradient(0, 0, 0, 1024)
  shade.addColorStop(0, '#100b0bfa')
  shade.addColorStop(0.35, '#160d081a')
  shade.addColorStop(0.84, '#160d0800')
  shade.addColorStop(1, '#21100c33')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 2048, 1024)
  for (const x of [122, 1926]) {
    const shadow = ctx.createRadialGradient(x, 868, 8, x, 868, 244)
    shadow.addColorStop(0, '#130509ff')
    shadow.addColorStop(1, '#35091600')
    ctx.fillStyle = shadow
    ctx.fillRect(0, 0, 2048, 1024)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function Curtain({ wing = false }: { wing?: boolean }) {
  const geometry = useMemo(() => {
    const width = wing ? 1.64 : 11.95
    const folds = wing ? 6 : 34
    const cloth = new THREE.PlaneGeometry(width, 5.05, folds * 20, 32)
    const { position, uv } = cloth.attributes
    const colors = []
    const dye = new THREE.Color(wing ? '#cb1538' : '#72717b')
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i)
      const v = uv.getY(i)
      const phase = u * folds * Math.PI * 2 + (1 - v) ** 3 * Math.sin(u * 39) * 0.9
      const fold = Math.cos(phase) + 0.21 * Math.sin(2 * phase)
      const depth = fold * (wing ? 0.123 : 0.092) + Math.sin(u * 31) * 0.04
      position.setZ(i, depth)
      position.setY(i, position.getY(i) + (1 - v) ** 10 * (0.017 * fold + 0.018))
      const fade = (0.32 + 0.68 * Math.sin(Math.PI * (0.06 + v * 0.93))) * (0.64 + fold * 0.33)
      colors.push(...dye.clone().multiplyScalar(fade).toArray())
    }
    cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    cloth.computeVertexNormals()
    return cloth
  }, [wing])
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.88} />
    </mesh>
  )
}

const metal = '#353944'
const casing = '#1c2028'

function Frame() {
  const deck = useMemo(makeDeck, [])
  return <>
    <mesh rotation-x={-Math.PI / 2} position-y={0.002}>
      <planeGeometry args={[12, 6]} />
      <meshStandardMaterial map={deck} roughness={0.65} />
    </mesh>
    <mesh position-y={-0.58}>
      <boxGeometry args={[11.98, 1.14, 5.98]} />
      <meshStandardMaterial color="#2a1914" />
    </mesh>
    {Array.from({ length: 7 }, (_, i) =>
      <mesh key={i} position={[0, -0.126 - i * 0.157, 0]}>
        <boxGeometry args={[12, 0.15, 6]} />
        <meshStandardMaterial color={['#794e36','#815439','#775039','#725038'][i % 4]} />
      </mesh>
    )}
    <mesh position-y={-0.025}>
      <boxGeometry args={[12.045, 0.05, 6.05]} />
      <meshStandardMaterial color="#b68052" />
    </mesh>
    <group position={[0, 2.525, -2.83]}><Curtain /></group>
    {[-1, 1].map(side => <group key={side}>
      <mesh position={[side * 5.96, 2.5, -0.27]}>
        <boxGeometry args={[0.08, 5, 5.46]} />
        <meshStandardMaterial color="#16171e" />
      </mesh>
      <group position={[side * 5.18, 2.525, 2.39]}><Curtain wing /></group>
      <mesh position={[side * 5.74, 4.98, 0.35]}>
        <boxGeometry args={[0.085, 0.1, 5.38]} />
        <meshStandardMaterial color={metal} />
      </mesh>
    </group>)}
    {[frontBar,stageBar].map(({y,z}) => <group key={z} position={[0,y,z]}>
      <mesh rotation-z={Math.PI/2}>
        <cylinderGeometry args={[0.055,0.055,11.86,16]} />
        <meshStandardMaterial color="#595e69" metalness={0.42} />
      </mesh>
      {[-5.74,5.74].map(x => <mesh position-x={x} key={x}>
        <cylinderGeometry args={[0.082,0.082,0.16]} />
        <meshStandardMaterial color={casing} />
      </mesh>)}
    </group>)}
  </>
}

const Lamp = memo(function Lamp({ fixture, selected, setting, blackout, haze }: {
  fixture: Fixture
  selected: boolean
  setting: Setting
  blackout: boolean
  haze: boolean
}) {
  const { family, mount } = fixture
  const wash = family === 'wash'
  const halogen = family === 'halogen'
  const color = families[family].color
  const radius = halogen ? 0.18 : 0.145
  const depth = halogen ? 0.48 : 0.26
  const light = lightModel(fixture, setting, blackout)
  const target = useMemo(() => new THREE.Object3D(), [])
  const lens = depth / 2 + 0.039
  return <>
    <primitive object={target} position={light.target} />
    <spotLight position={light.pivot} target={target}
      color={light.color} intensity={light.power} decay={0} angle={light.angle}
      distance={light.length + 2.5} penumbra={0.52} />
    <group position={mount} rotation-y={wash ? light.yaw : 0}>
      <mesh position-y={-0.09}>
        <boxGeometry args={[wash ? 0.47 : 0.09, 0.19, 0.21]} />
        <meshStandardMaterial color={metal} />
      </mesh>
      {[-1,1].map(side => <mesh key={side} position={[side * (radius + 0.035),wash ? -0.35 : -0.245,0]}>
        <boxGeometry args={[0.045, wash ? 0.38 : 0.24, 0.085]} />
        <meshStandardMaterial color={metal} />
      </mesh>)}
    </group>
    <group position={light.pivot} rotation={[light.pitch, light.yaw, 0, 'YXZ']}>
      <mesh rotation-x={Math.PI/2}>
        <cylinderGeometry args={[radius, radius * 0.91, depth, 16]} />
        <meshStandardMaterial color={casing} />
      </mesh>
      <mesh position-z={depth/2} rotation-x={Math.PI/2}>
        <cylinderGeometry args={[radius + 0.018,radius + 0.018,0.07,24]} />
        <meshStandardMaterial color={selected ? color : '#494e56'} />
      </mesh>
      <mesh position-z={lens}>
        <circleGeometry args={[radius*0.84,24]} />
        <meshBasicMaterial color={light.lens} toneMapped={false} />
      </mesh>
      {haze && light.power > 0 && <Beam light={light} start={lens} aperture={radius * 0.84} />}
    </group>
  </>
})

export type LightingProps = { look: Look, blackout: boolean, haze: boolean, workLight: boolean }

export function Stage({ selected, look, blackout, haze, workLight }: LightingProps & {
  selected: string | null
}) {
  const fill = workLight ? 1 : 0.14
  return <>
    <hemisphereLight args={['#eef2ff', '#e3b496', 1.25 * fill]} />
    <directionalLight position={[4,8,7]} intensity={1.6 * fill} color="#fff4e3" />
    <directionalLight position={[-5,6,-3]} intensity={1.25 * fill} color="#c0d0ff" />
    <pointLight position={[0,3.8,1.8]} intensity={workLight ? 18 : 0} color="#ffdfb1" />
    <Frame />
    {rig.map(fixture => <Lamp key={fixture.id} fixture={fixture} selected={selected === fixture.id}
      setting={look[fixture.id]} blackout={blackout} haze={haze} />)}
  </>
}
