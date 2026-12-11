/** Lightweight, illustrative Mediterranean surroundings. No textures or timers.
 * Coordinates are the demo's metre-based Three.js coordinates, not a GIS model.
 */
export function createEnvironment({ THREE, scene, meta = {}, groundMeshes = [] }) {
  if (!THREE || !scene) throw new Error('createEnvironment needs THREE and scene');
  const group = new THREE.Group();
  group.name = 'Almadrava_Lightweight_Environment';
  group.userData.decorative = true;
  const geometries = new Set(), materials = new Set(), batches = [];
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0);
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3(), scaling = new THREE.Vector3();
  const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
  let seed = 120426;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
  const range = (a, b) => a + random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const sourceName = mesh => `${mesh.name} ${mesh.parent?.name ?? ''}`.toLowerCase();
  const house = meta.houseBoundsBlender ?? [[-8.054, -9.065, -3.2], [13.796, 7.703, 2.9]];
  const footprint = [house[0][0], -house[1][1], house[1][0], -house[0][1]];
  const points = (meta.pois ?? []).map(p => p.three ?? [p.pos[0], p.pos[2], -p.pos[1]]);
  const vegetationBounds = [];
  scene.updateMatrixWorld(true);
  scene.traverse(m => {
    if (m.isMesh && /pino|pampa|mata_|olivo|alocasia|planta_hojas/.test(sourceName(m))) {
      const box = new THREE.Box3().setFromObject(m);
      if (!box.isEmpty()) vegetationBounds.push(box);
    }
  });
  const protectedArea = (x, z, margin = .9) => {
    if (x > footprint[0] - margin && x < footprint[2] + margin &&
        z > footprint[1] - margin && z < footprint[3] + margin) return true;
    // Keep the entry-to-garden corridor, vehicle access and stair approach clear.
    if (x > 12 && x < 20.2 && z > -3.1 && z < .9) return true;
    if (x > 5.5 && x < 20 && z > 3.2 && z < 10) return true;
    if (x > -10.15 && x < -8.7 && z > -9.5 && z < 10) return true;
    return points.some(p => Math.hypot(x - p[0], z - p[2]) < 1.65 + margin * .2);
  };
  const overlapsExistingPlant = (x, z, margin = .22) => vegetationBounds.some(b =>
    x > b.min.x - margin && x < b.max.x + margin && z > b.min.z - margin && z < b.max.z + margin);
  const sampleGround = (x, z) => {
    ray.set(new THREE.Vector3(x, 35, z), down); ray.near = 0; ray.far = 85;
    const hit = ray.intersectObjects(groundMeshes, false).find(h => h.face &&
      h.face.normal.clone().transformDirection(h.object.matrixWorld).y > .55);
    if (!hit) return null;
    if (/asfalto|calle_|acera|suelo_coche|adoquin|solera_|escalera|losa_|piscina/.test(sourceName(hit.object))) return null;
    return { y: hit.point.y, normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld), source: hit.object.name };
  };
  function material(type, options) {
    const m = new THREE[type](options); materials.add(m); return m;
  }
  function ownGeometry(g) { geometries.add(g); return g; }
  function batch(name, geometry, mat, records) {
    if (!records.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, mat, records.length);
    mesh.name = name; mesh.castShadow = false; mesh.receiveShadow = true;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      position.fromArray(r.position); scaling.fromArray(r.scale);
      quaternion.copy(r.quaternion ?? new THREE.Quaternion().setFromAxisAngle(up, r.yaw ?? 0));
      matrix.compose(position, quaternion, scaling); mesh.setMatrixAt(i, matrix);
      if (r.color) mesh.setColorAt(i, new THREE.Color(r.color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere(); mesh.computeBoundingBox();
    group.add(mesh); batches.push(mesh); return mesh;
  }

  // Open the south-east sector (+X/-Z) so sea views retain an unobstructed horizon.
  const arcStart = .18, arcEnd = 4.32, centerX = 3;
  const foothillHeight = (r, a) => -4.5 + smooth((r - 28) / 42) *
    (4 + 2.8 * Math.sin(a * 2.6 + .4) + 1.2 * Math.sin(a * 5.2));
  function landscape(name, radii, heightAt, color, haze = 0) {
    const positions = [], colors = [], segments = 76;
    const sky = new THREE.Color('#b6d2d7'), base = new THREE.Color(color).lerp(sky, haze);
    const light = new THREE.Vector3(-.4, .8, -.3).normalize();
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), normal = new THREE.Vector3();
    const vertices = radii.map((r, row) => Array.from({ length: segments + 1 }, (_, i) => {
      const a = arcStart + (arcEnd - arcStart) * i / segments;
      return new THREE.Vector3(centerX + Math.cos(a) * r, heightAt(row, r, a), Math.sin(a) * r);
    }));
    function triangle(a, b, c) {
      A.copy(a); B.copy(b); C.copy(c); normal.crossVectors(B.sub(A), C.sub(A)).normalize();
      const shade = .88 + .12 * Math.abs(normal.dot(light));
      const tinted = base.clone().multiplyScalar(shade);
      for (const v of [a, b, c]) { positions.push(v.x, v.y, v.z); colors.push(tinted.r, tinted.g, tinted.b); }
    }
    for (let row = 0; row < radii.length - 1; row++) for (let i = 0; i < segments; i++) {
      triangle(vertices[row][i], vertices[row + 1][i], vertices[row][i + 1]);
      triangle(vertices[row][i + 1], vertices[row + 1][i], vertices[row + 1][i + 1]);
    }
    const geometry = ownGeometry(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material('MeshBasicMaterial', { vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    mesh.name = name; mesh.castShadow = false; group.add(mesh); return mesh;
  }
  landscape('Low_foothills', [28, 42, 59, 80], (_, r, a) => foothillHeight(r, a), '#8b987b', .08);
  for (const [layer, r, height, color, haze] of [
    [0, 168, 43, '#7f999d', .56], [1, 127, 31, '#718d89', .40], [2, 91, 20, '#6d8979', .23]
  ]) {
    landscape(`Hazy_ridge_${layer}`, [r - 24, r, r + 25], (row, radius, a) => {
      const silhouette = .52 + .31 * Math.sin(a * 1.8 + layer * 1.1) + .13 * Math.sin(a * 4.7 + layer);
      const edgeFade = smooth((a - arcStart) / .32) * smooth((arcEnd - a) / .32);
      return row === 1 ? -3 + Math.max(.18, silhouette) * height * edgeFade : -5.2;
    }, color, haze);
  }

  const trunks = [], crowns = [], pinePlacements = [];
  const trunkGeometry = ownGeometry(new THREE.CylinderGeometry(1, 1, 1, 5, 1));
  const crownGeometry = ownGeometry(new THREE.SphereGeometry(1, 7, 4).scale(1, .34, 1));
  const bark = material('MeshStandardMaterial', { color: '#ffffff', roughness: 1, flatShading: true });
  const needles = material('MeshStandardMaterial', { color: '#ffffff', roughness: 1, flatShading: true, envMapIntensity: .15 });
  const pineColors = ['#435e3b', '#4b6742', '#526d45', '#3c5738', '#5b734b'];
  function branch(start, end, radius, color) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), direction = b.clone().sub(a);
    trunks.push({ position: a.add(b).multiplyScalar(.5).toArray(), scale: [radius, direction.length(), radius], quaternion: new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()), color });
  }
  function pine(x, y, z, height, spread, kind) {
    pinePlacements.push({ x, y, z, height, radius: spread * 1.15, kind });
    const angle = range(0, Math.PI * 2), leanX = range(-.28, .28), leanZ = range(-.28, .28);
    const top = [x + leanX, y + height, z + leanZ];
    branch([x, y, z], [top[0], y + height * .83, top[2]], height * .018, '#75664f');
    for (let i = 0; i < 3; i++) {
      const a = angle + i * Math.PI * 2 / 3, ox = Math.cos(a) * spread * .44, oz = Math.sin(a) * spread * .44;
      branch([x + leanX * .6, y + height * .67, z + leanZ * .6], [top[0] + ox, top[1] - .15, top[2] + oz], height * .009, '#817057');
      crowns.push({ position: [top[0] + ox, top[1] + range(-.15, .12), top[2] + oz], scale: [spread * .78, spread * range(.8, 1.1), spread * .78], yaw: a, color: pineColors[Math.floor(random() * pineColors.length)] });
    }
    crowns.push({ position: [top[0], top[1] + spread * .13, top[2]], scale: [spread * .85, spread, spread * .82], yaw: angle, color: pineColors[Math.floor(random() * pineColors.length)] });
  }
  const forestPositions = [];
  for (let attempt = 0; forestPositions.length < 56 && attempt < 400; attempt++) {
    const a = range(arcStart + .12, arcEnd - .12), r = range(31, 74);
    const x = centerX + Math.cos(a) * r, z = Math.sin(a) * r;
    if (forestPositions.some(p => Math.hypot(x - p[0], z - p[1]) < 5.5)) continue;
    forestPositions.push([x, z]); pine(x, foothillHeight(r, a), z, range(4.5, 8.5), range(1.7, 2.7), 'background');
  }
  for (const [x, z] of [[-9.9, -12.6], [-7.3, -17.8], [-2.7, -22.5], [2.4, -28.3], [-10.6, 6.7]]) {
    if (protectedArea(x, z, 2.9) || overlapsExistingPlant(x, z, 1.2)) continue;
    const ground = sampleGround(x, z); if (!ground) continue;
    pine(x, ground.y, z, range(5.2, 7.4), range(1.75, 2.3), 'nearby');
  }
  batch('Pine_trunks_and_branches', trunkGeometry, bark, trunks);
  batch('Umbrella_pine_crowns', crownGeometry, needles, crowns);

  const shrubs = [], grasses = [], flowers = [], stones = [], gardenPlacements = [];
  const bushGeometry = ownGeometry(new THREE.IcosahedronGeometry(1, 0));
  const leafMaterial = material('MeshStandardMaterial', { color: '#ffffff', roughness: 1, flatShading: true, envMapIntensity: .1 });
  const grassMaterial = material('MeshStandardMaterial', { color: '#ffffff', roughness: 1, side: THREE.DoubleSide });
  const flowerMaterial = material('MeshStandardMaterial', { color: '#ffffff', roughness: 1 });
  const stoneMaterial = material('MeshStandardMaterial', { color: '#ffffff', roughness: 1, flatShading: true });
  const blades = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, h = .68 + .28 * ((i * 3) % 5) / 4, bend = .18 + .14 * (i % 3);
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * .035, pz = dx * .035;
    const b0 = [-px, 0, -pz], b1 = [px, 0, pz], m0 = [dx * bend * .45 - px * .6, h * .55, dz * bend * .45 - pz * .6], m1 = [dx * bend * .45 + px * .6, h * .55, dz * bend * .45 + pz * .6], tip = [dx * bend, h, dz * bend];
    for (const v of [b0, b1, m0, b1, m1, m0, m0, m1, tip]) blades.push(...v);
  }
  const grassGeometry = ownGeometry(new THREE.BufferGeometry());
  grassGeometry.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3)); grassGeometry.computeVertexNormals();
  const regions = [[20.5, 22.8, -2.7, 2.8], [-8.5, 3, -13.2, -10.1], [-10.85, -10.2, -6.5, 8.2]];
  for (let attempt = 0; gardenPlacements.length < 98 && attempt < 720; attempt++) {
    const region = regions[attempt % regions.length], x = range(region[0], region[1]), z = range(region[2], region[3]);
    if (protectedArea(x, z) || overlapsExistingPlant(x, z) || gardenPlacements.some(p => Math.hypot(x - p.x, z - p.z) < .42)) continue;
    const ground = sampleGround(x, z); if (!ground) continue;
    const y = ground.y + .008, yaw = range(0, Math.PI * 2), size = range(.28, .53);
    const alignment = new THREE.Quaternion().setFromUnitVectors(up, ground.normal).multiply(new THREE.Quaternion().setFromAxisAngle(up, yaw));
    gardenPlacements.push({ x, y, z, source: ground.source });
    if (gardenPlacements.length % 3 === 0) {
      shrubs.push({ position: [x, y + size * .5, z], scale: [size, size * .62, size * .8], quaternion: alignment, color: ['#74805b', '#65774f', '#7b8b65'][gardenPlacements.length % 3] });
      shrubs.push({ position: [x + size * .24, y + size * .45, z + size * .22], scale: [size * .72, size * .52, size * .7], quaternion: alignment, color: '#8b9972' });
    } else {
      grasses.push({ position: [x, y, z], scale: [size * 1.2, size * range(.9, 1.45), size * 1.2], quaternion: alignment, color: gardenPlacements.length % 4 === 0 ? '#b0aa78' : '#899268' });
      if (gardenPlacements.length % 5 === 0) flowers.push({ position: [x, y + size * 1.1, z], scale: [.045, .075, .045], yaw, color: '#b7a4c2' });
    }
    if (gardenPlacements.length % 11 === 0) stones.push({ position: [x + .22, y + .045, z - .12], scale: [.19, .08, .14], yaw, color: '#a5a58e' });
  }
  batch('Garden_mastic_and_sage', bushGeometry, leafMaterial, shrubs);
  batch('Garden_grass_tufts', grassGeometry, grassMaterial, grasses);
  batch('Garden_lavender_tips', bushGeometry, flowerMaterial, flowers);
  batch('Garden_small_stones', bushGeometry, stoneMaterial, stones);
  group.updateMatrixWorld(true); scene.add(group);

  let triangles = 0, drawCalls = 0, geometryBytes = 0, instanceBytes = 0;
  group.traverse(mesh => { if (!mesh.isMesh) return; drawCalls++;
    triangles += (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
    if (mesh.isInstancedMesh) instanceBytes += mesh.instanceMatrix.array.byteLength + (mesh.instanceColor?.array.byteLength ?? 0);
  });
  for (const g of geometries) { for (const a of Object.values(g.attributes)) geometryBytes += a.array.byteLength; geometryBytes += g.index?.array.byteLength ?? 0; }
  const stats = { drawCalls, triangles, sharedGeometries: geometries.size, geometryBytes, instanceBytes, estimatedBufferBytes: geometryBytes + instanceBytes,
    textureBytes: 0, animationLoops: 0, shadowCastingMeshes: 0, backgroundPines: forestPositions.length,
    nearbyPines: pinePlacements.filter(p => p.kind === 'nearby').length, gardenPlantingPoints: gardenPlacements.length,
    pinePlacements, gardenPlacements, protectedFootprint: footprint, openSeaSector: '+X / -Z', illustrativeTerrain: true };
  group.userData.environmentStats = stats;
  return { group, stats, dispose() {
    scene.remove(group); for (const mesh of batches) mesh.dispose();
    for (const g of geometries) g.dispose(); for (const m of materials) m.dispose();
  } };
}
