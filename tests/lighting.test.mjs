import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Vector3 } from 'three'
import { rig, frontBar, stageBar } from '../src/fixtures.ts'
import { initialLook, lightModel, updateLight } from '../src/lighting.ts'

const washes = rig.filter(f => f.family === 'wash').sort((a, b) => a.mount.x - b.mount.x)
const model = (fixture, look, blackout = false) => lightModel(fixture, look[fixture.id], blackout)

test('both trusses share height and all 18 fixtures follow the audience numbering', () => {
  assert.equal(frontBar.y, stageBar.y)
  assert.ok(frontBar.z > stageBar.z)
  assert.equal(rig.length, 18)
  assert.equal(washes.length, 2)
  function order(bar) {
    return rig.filter(f => f.mount.z === bar.z && f.mount.y === bar.y)
      .sort((a, b) => a.mount.x - b.mount.x).map(f => f.id)
  }
  assert.deepEqual(order(frontBar), ['H1', washes[0].id, 'H2', 'H3', 'H4', 'H5', washes[1].id, 'H6'])
  assert.deepEqual(order(stageBar), ['H7', 'H8', 'P1', 'H9', 'P2', 'P3', 'H10', 'P4', 'H11', 'H12'])
})

test('front pools overlap, audience lights point out, curtain and floor lights aim at their surfaces', () => {
  const look = initialLook(rig)
  let previous
  for (const fixture of rig) {
    const { target, pivot, radius, color } = model(fixture, look)
    if (fixture.family === 'wash') continue
    if (fixture.family === 'halogen') assert.ok(color.r > color.g && color.g > color.b)
    if (['H7', 'H12'].includes(fixture.id)) {
      assert.ok(target.z > 3 && target.z > pivot.z)
    } else if (['H8', 'H11'].includes(fixture.id)) {
      assert.ok(target.z < -2.7 && target.y > 0 && target.y < 5)
    } else {
      assert.equal(target.y, 0)
      assert.ok(Math.abs(target.x) < 6 && Math.abs(target.z) <= 3)
      if (pivot.z === frontBar.z) {
        if (previous) assert.ok(previous.x + previous.radius > target.x - radius)
        previous = { x: target.x, radius }
      }
    }
  }
})

test('each fixture responds independently and intensity zero and blackout extinguish all outputs', () => {
  const look = initialLook(rig)
  const original = structuredClone(look)
  for (const fixture of rig) {
    const { id } = fixture
    const low = updateLight(look, id, { intensity: 30 })
    const high = updateLight(low, id, { intensity: 85 })
    assert.ok(model(fixture, low).power > 0)
    assert.ok(model(fixture, high).power > model(fixture, low).power)
    const off = updateLight(high, id, { intensity: 0 })
    for (const light of [model(fixture, off), model(fixture, high, true)]) {
      assert.equal(light.power, 0)
      assert.deepEqual(light.lens.toArray(), [0, 0, 0])
      assert.deepEqual(light.haze.toArray(), [0, 0, 0])
    }
    assert.deepEqual(model(fixture, high), model(fixture, updateLight(off, id, { intensity: 85 })))
    for (const other of rig) {
      if (other !== fixture) assert.deepEqual(off[other.id], original[other.id])
    }
  }
  assert.deepEqual(look, original)
})

test('each color-capable fixture changes color independently at constant intensity', () => {
  const look = initialLook(rig)
  for (const fixture of rig.filter(f => f.family !== 'halogen')) {
    const red = updateLight(look, fixture.id, { color: '#ff0000', intensity: 75 })
    const blue = updateLight(red, fixture.id, { color: '#0000ff' })
    assert.equal(model(fixture, red).power, model(fixture, blue).power)
    for (const key of ['color', 'lens', 'haze']) {
      assert.ok(model(fixture, red)[key].r > 0 && model(fixture, red)[key].b === 0)
      assert.ok(model(fixture, blue)[key].b > 0 && model(fixture, blue)[key].r === 0)
    }
    for (const other of rig) {
      if (other !== fixture) assert.deepEqual(blue[other.id], look[other.id])
    }
  }
})

test('both moving heads track the curtain and deck and change width independently of aim', () => {
  const look = initialLook(rig)
  for (const fixture of washes) {
    const other = washes.find(f => f !== fixture)
    for (const pan of [0, 50, 100]) {
      for (const tilt of [0, 25, 50, 75, 100]) {
        const narrow = updateLight(look, fixture.id, { pan, tilt, zoom: 12 })
        const wide = updateLight(narrow, fixture.id, { zoom: 42 })
        const beam = model(fixture, narrow)
        const broad = model(fixture, wide)
        assert.ok(broad.angle > beam.angle && broad.radius > beam.radius)
        assert.deepEqual(beam.target, broad.target)
        assert.equal(Math.sign(beam.target.x), Math.sign(pan - 50))
        if (tilt < 50) assert.ok(beam.target.z < -2.7 && beam.target.y > 0)
        else assert.equal(beam.target.y, 0)
        const forward = new Vector3(0, 0, 1).applyEuler(new Euler(beam.pitch, beam.yaw, 0, 'YXZ'))
        assert.ok(beam.pivot.clone().addScaledVector(forward, beam.length).distanceTo(beam.target) < 1e-8)
        assert.deepEqual(model(other, wide), model(other, look))
      }
    }
  }
})
