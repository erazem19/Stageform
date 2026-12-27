import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Vector3,
} from 'three'

// Each section gives the height, center and elliptical radii in millimeters.
type Section = [height: number, x: number, z: number, radiusX: number, radiusZ: number]

function form(sections: Section[]) {
  const centers = sections.map(([y, x, z]) => new Vector3(x, y, z))
  const radii = sections.map(([, , , rx, rz]) => new Vector3(rx, rz, 0))
  const steps = (sections.length - 1) * 4
  const spine = new CatmullRomCurve3(centers).getPoints(steps)
  const profile = new CatmullRomCurve3(radii).getPoints(steps)
  const sides = 24
  const vertices: number[] = []
  const indices: number[] = []

  spine.forEach(({ x, y, z }, ring) => {
    const radius = profile[ring]
    for (let side = 0; side < sides; side++) {
      const angle = side * 2 * Math.PI / sides
      vertices.push(x + radius.x * Math.cos(angle), y, z + radius.y * Math.sin(angle))
      if (ring === 0) continue
      const a = ring * sides + side
      const b = ring * sides + (side + 1) % sides
      indices.push(a - sides, a, b, a - sides, b, b - sides)
    }
  })

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const head = form([
  [1515, 0, 65, 0, 0],
  [1535, 0, 45, 46, 60],
  [1580, 0, 26, 68, 87],
  [1645, 0, 17, 81, 100],
  [1707, 0, 12, 72, 83],
  [1740, 0, 12, 43, 50],
  [1750, 0, 12, 0, 0],
])

const torso = form([
  [822, 0, 0, 0, 0],
  [862, 0, -9, 127, 89],
  [941, 0, -12, 162, 116],
  [1090, 0, 0, 137, 95],
  [1240, 0, 9, 162, 111],
  [1335, 0, 4, 181, 120],
  [1390, 0, -3, 206, 93],
  [1437, 0, -4, 182, 68],
  [1483, 0, -3, 67, 63],
  [1545, 0, 4, 54, 59],
  [1590, 0, 6, 0, 0],
])

const arm = form([
  [681, 320, 68, 0, 0],
  [713, 319, 76, 21, 40],
  [777, 315, 87, 28, 48],
  [851, 301, 66, 27, 33],
  [997, 276, 3, 47, 51],
  [1093, 254, -20, 42, 48],
  [1225, 226, -6, 55, 62],
  [1375, 187, 0, 60, 74],
  [1420, 173, 0, 48, 57],
  [1445, 161, 0, 0, 0],
])

const leg = form([
  [38, 150, -13, 0, 0],
  [94, 150, -16, 33, 43],
  [320, 136, -32, 54, 67],
  [489, 120, 10, 53, 61],
  [665, 104, 7, 77, 95],
  [840, 88, -8, 87, 105],
  [915, 82, -14, 73, 95],
  [963, 79, -15, 0, 0],
])

const shoe = form([
  [0, 0, 53, 0, 0],
  [3, 0, 53, 48, 127],
  [37, 0, 53, 49, 126],
  [60, 0, 42, 45, 115],
  [93, 0, 3, 37, 67],
  [120, 0, -15, 30, 41],
  [137, 0, -16, 0, 0],
])

const ivory = new MeshStandardMaterial({ color: '#fff3db', roughness: 0.72 })

export default function Performer() {
  return (
    <group scale={0.001}>
      <mesh geometry={head} material={ivory} rotation-y={-0.16} />
      <mesh geometry={torso} material={ivory} />
      {[-1, 1].map(side => (
        <group key={side} scale-x={side}>
          <mesh geometry={arm} material={ivory} />
          <mesh geometry={leg} material={ivory} />
          <mesh geometry={shoe} material={ivory} position={[150, 0, 0]} rotation-y={0.18} />
          <mesh rotation-x={-Math.PI / 2} position={[153, 2, 45]} scale={[160, 270, 1]}>
            <planeGeometry args={[2, 2]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              vertexShader={`
                varying vec2 vUv;
                void main() {
                  vUv = uv;
                  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
              `}
              fragmentShader={`
                varying vec2 vUv;
                void main() {
                  float fade = smoothstep(0.0, 0.5, distance(vUv, vec2(0.5)));
                  gl_FragColor = vec4(0.02, 0.01, 0.0, 0.56 * (1.0 - fade));
                }
              `}
            />
          </mesh>
        </group>
      ))}
    </group>
  )
}
