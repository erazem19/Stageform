import { AdditiveBlending, DoubleSide } from 'three'
import type { LightModel } from './lighting'

// A translucent tapered shell suggests haze. The actual pool of light comes from
// the spotlight, which also illuminates the cloth folds and performer.
export default function Beam({ light, start, aperture }: {
  light: LightModel
  start: number
  aperture: number
}) {
  const length = light.length - start
  return <mesh position-z={start + length / 2} rotation-x={Math.PI/2}>
    <cylinderGeometry args={[light.radius, aperture, length, 48, 1, true]} />
    <shaderMaterial transparent depthWrite={false} blending={AdditiveBlending}
      side={DoubleSide} forceSinglePass uniforms={{ hue: {value:light.haze} }}
      vertexShader={`
        varying float along;
        varying vec3 surface;
        varying vec3 toEye;
        void main() {
          vec4 eyeSpace = modelViewMatrix * vec4(position, 1.);
          surface = normalMatrix * normal;
          toEye = -eyeSpace.xyz;
          along = uv.y;
          gl_Position = projectionMatrix * eyeSpace;
        }
      `}
      fragmentShader={`
        uniform vec3 hue;
        varying float along;
        varying vec3 surface;
        varying vec3 toEye;
        void main() {
          float edge = abs(dot(normalize(surface), normalize(toEye)));
          float mist = smoothstep(0., .18, along) * pow(1. - along * .82, 2.);
          gl_FragColor = vec4(hue, mist * smoothstep(0.,.68,edge));
          #include <colorspace_fragment>
        }
      `} />
  </mesh>
}
