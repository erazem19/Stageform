import { Vector3 } from 'three'

export const families = {
  halogen: { name: 'Halogen', color: '#ffba6b', tint: '#35291e' },
  par: { name: 'LED PAR', color: '#56d9eb', tint: '#142f37' },
  wash: { name: 'Jet Wash', color: '#be99ff', tint: '#2c2340' },
}

export type Family = keyof typeof families
export type Fixture = {
  id: string
  family: Family
  mount: Vector3
  aim: Vector3
  placement: string
}

// Relative scene units. Positive X is audience right and positive Z is downstage.
export const stageBar = { y: 4.85, z: 0.65 }
export const frontBar = { y: stageBar.y, z: 5.35 }

const fixtures: Fixture[] = []
for (const [index, x] of [-4.25, -2.55, -0.85, 0.85, 2.55, 4.25].entries()) {
  fixtures.push({
    id: 'H' + (index + 1),
    family: 'halogen',
    mount: new Vector3(x, frontBar.y, frontBar.z),
    aim: new Vector3(x, 0, 0.45),
    placement: 'Audience truss · Front wash',
  })
}

// Seen from the audience, each half of the rig mirrors the other.
for (const side of [-1, 1]) {
  const left = side < 0
  function hang(id: string, family: Family, x: number, targetZ: number, placement: string) {
    fixtures.push({
      family, id, placement,
      mount: new Vector3(x * side, stageBar.y, stageBar.z),
      aim: new Vector3(x * side * 0.85, targetZ < -2 ? 2.5 : 0, targetZ),
    })
  }
  hang(left ? 'H7' : 'H12', 'halogen', 4.35, 7, 'Stage truss · Toward audience')
  hang(left ? 'H8' : 'H11', 'halogen', 3.35, -2.88, 'Stage bar · Back curtain')
  hang(left ? 'H9' : 'H10', 'halogen', 1.91, 1.95, 'Stage bar · Stage floor')
  hang(left ? 'P1' : 'P4', 'par', 2.87, -0.25, 'Stage bar · Stage wash')
  hang(left ? 'P2' : 'P3', 'par', 1.43, 0.8, 'Stage bar · Stage wash')
  fixtures.push({
    id: left ? 'Jet Wash L' : 'Jet Wash R',
    family: 'wash',
    mount: new Vector3(3.4 * side, frontBar.y, frontBar.z),
    aim: new Vector3(3.2 * side, 2.5, -2.88),
    placement: 'Audience truss · Back curtain',
  })
}

export const rig = fixtures.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
