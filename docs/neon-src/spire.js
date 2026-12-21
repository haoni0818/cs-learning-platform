import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Four open pylons leave the illuminated reactor visible from every street.
export function createSpire(T, root, glow) {
  const tau = Math.PI * 2;
  const metal = (color, metalness = .42, roughness = .37) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const light = (color, power = 1) =>
    new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });
  const hull = metal(0x242651);
  const shadow = metal(0x0b1029, .32, .58);
  const armour = metal(0x424978);
  const alloy = metal(0x7985ad, .62, .27);
  const sapphire = metal(0x145898, .53, .19);
  const ice = light(0x19efff, 2.3);
  const azure = light(0x087fdd, 1.25);
  const violet = light(0x9966ff, 1.85);
  const pearl = light(0xffe1a3, 2.1);
  const windows = light(0x568ad8, .86);
  const white = light(0xabffff, 3.6);
  const stage = new T.Group();
  stage.rotation.y = .59;
  root.add(stage);

  // Bake the static architectural detail into one buffer per surface finish.
  const batches = new Map();
  function part(mat, geometry, x, y, z, angle = 0) {
    geometry.translate(x, y, z).rotateY(angle);
    if (!batches.has(mat)) batches.set(mat, []);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    batches.get(mat).push(flat);
    if (flat !== geometry) geometry.dispose();
  }
  function box(mat, x, y, z, w, h, d, a = 0) {
    part(mat, new T.BoxGeometry(w, h, d), x, y, z, a);
  }
  // A ruled panel between offset rectangular sections with a sloping roof.
  function blade(mat, a, lo, hi, roofSlope = 0) {
    const g = new T.BoxGeometry();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      const [x, y, z, width, depth] = top ? hi : lo;
      const s = p.getX(i), t = p.getZ(i);
      p.setXYZ(i, x + width * s, y + (top ? roofSlope * s : 0), z + depth * t);
    }
    g.computeVertexNormals();
    part(mat, g, 0, 0, 0, a);
  }
  function drum(mat, y, bottom, top, h, sides = 12) {
    const g = new T.CylinderGeometry(top, bottom, h, sides).rotateY(Math.PI / sides);
    part(mat, g, 0, y, 0);
  }
  const hoop = (radius, wire, length = tau) =>
    new T.TorusGeometry(radius, wire, 6, Math.ceil(80 * length / tau) + 2, length)
      .rotateX(-Math.PI / 2);
  function ring(mat, y, r, wire) {
    part(mat, hoop(r, wire), 0, y, 0);
  }

  // Terraced landing platform and recessed, segmented runway lights.
  drum(shadow, .066, 1.075, 1.075, .132, 8);
  drum(armour, .157, 1.085, .965, .085, 8);
  drum(hull, .24, .94, .94, .10, 8);
  drum(shadow, .323, .94, .83, .075, 8);
  ring(azure, .209, .906, .012);
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8;
    box(i % 2 ? violet : ice, 0, .096, .997, .54, .019, .015, a);
    box(shadow, 0, .256, .87, .47, .063, .036, a);
    for (let k = -2; k <= 2; k++)
      box(k === 0 ? pearl : windows, k * .078, .257, .89, .046, .018, .008, a);
  }

  // The nested, faceted glass column has a bright inner spine and darker sides.
  drum(sapphire, 2.07, .39, .285, 3.46, 8);
  drum(azure, 2.15, .31, .282, 3.54, 8);
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    box(shadow, 0, 1.95, .354, .375, 3.19, .104, a);
    box(sapphire, 0, 2.09, .413, .29, 3.23, .024, a);
    box(azure, 0, 2.09, .433, .185, 3.2, .022, a);
    box(ice, 0, 2.11, .448, .078, 3.16, .014, a);
    box(white, -.012, 2.11, .456, .017, 3.16, .005, a);
    for (const sign of [-1, 1]) {
      box(ice, sign * .123, 2.07, .429, .016, 3.06, .012, a);
      box(alloy, sign * .164, 1.97, .408, .024, 3.02, .064, a);
    }
    for (let j = 0; j < 6; j++) {
      const y = .67 + j * .51;
      box(hull, 0, y, .46, .36, .037, .042, a);
      box(azure, 0, y, .483, .14, .016, .007, a);
    }
    // Service entrances at the base and a projecting observatory at the crown.
    blade(hull, a, [0,.32,.64,.49,.49], [0,.77,.49,.37,.26]);
    box(shadow, 0, .491, .832, .267, .255, .036, a);
    box(azure, 0, .486, .852, .185, .212, .011, a);
    box(shadow, 0, .484, .86, .018, .214, .012, a);
    box(alloy, 0, .635, .79, .4, .033, .18, a);
    box(pearl, 0, .617, .879, .33, .012, .012, a);
    blade(hull, a, [0,3.34,.391,.43,.148], [0,3.62,.428,.48,.26]);
    box(armour, 0, 3.658, .439, .49, .078, .26, a);
    box(violet, 0, 3.644, .573, .399, .017, .013, a);
    box(shadow, 0, 3.743, .422, .38, .1, .223, a);
    for (let j = -2; j <= 2; j++)
      box(j === 0 ? white : ice, j * .066, 3.753, .537, .043, .046, .012, a);

    // Corner towers are widest near the ground, then peel away from the core.
    const corner = a + Math.PI / 4;
    blade(shadow, corner, [0,.32,.56,.469,.52], [0,3.85,.416,.302,.226]);
    blade(hull, corner, [0,.36,.62,.432,.396], [0,2.67,.503,.362,.28]);
    blade(armour, corner, [0,.327,.774,.488,.27], [0,1.25,.673,.423,.203], .14);
    blade(hull, corner, [0,.36,.852,.382,.16], [0,1.25,.71,.321,.192], .14);
    blade(armour, corner, [0,2.55,.496,.373,.322], [0,3.935,.539,.199,.169], .19);
    blade(hull, corner, [0,2.61,.591,.278,.162], [0,3.935,.594,.156,.093], .16);
    blade(ice, corner, [0,2.705,.679,.021,.012], [0,3.912,.645,.013,.012]);
    for (const s of [-1, 1]) {
      blade(alloy, corner, [s*.186,1.135,.743,.043,.097], [s*.155,2.628,.619,.036,.082]);
      blade(s < 0 ? violet : pearl, corner,
        [s*.184,1.188,.797,.016,.013], [s*.154,2.626,.663,.013,.012]);
      blade(s < 0 ? azure : violet, corner,
        [s*.148,.374,.939,.027,.012], [s*.116,1.19+s*.048,.811,.02,.012]);
      blade(hull, corner, [s*.213,1.74,.53,.053,.261], [s*.139,3.672,.428,.046,.132]);
      blade(violet, corner, [s*.215,1.786,.666,.018,.018], [s*.14,3.646,.498,.013,.013]);
    }
    for (let j = 0; j < 16; j++) {
      const y = 1.355 + j * .075;
      const z = .745 - .076 * (y - 1.355);
      box(shadow, 0, y, z, .277, .046, .058, corner);
      for (let k = -1; k <= 1; k++) {
        const pattern = (j * 11 + k * 5 + i * 7 + 7) % 13;
        if (pattern < 3) continue;
        box(pattern === 4 ? pearl : pattern > 9 ? azure : windows,
          k * .078, y, z + .032, .053, .024, .011, corner);
      }
    }
    for (let j = 0; j < 6; j++)
      box(armour, 0, .56 + j * .081, .915 - j * .012, .163, .029, .063, corner);
    box(violet, 0, 2.609, .675, .316, .019, .022, corner);
    box(alloy, .061, 3.991, .548, .021, .206, .024, corner);
    box(pearl, .061, 4.105, .548, .025, .044, .027, corner);
  }

  // A multi-tier magnetic bearing above the observatory.
  drum(shadow, 3.818, .464, .49, .119);
  drum(armour, 3.915, .494, .411, .084);
  drum(azure, 3.99, .339, .305, .077);
  ring(ice, 3.97, .377, .017);
  ring(violet, 4.045, .233, .017);
  drum(white, 4.047, .16, .119, .04);
  for (const [material, geometries] of batches) {
    const merged = mergeGeometries(geometries);
    stage.add(new T.Mesh(merged, material));
    geometries.forEach(g => g.dispose());
  }
  batches.clear();

  const jewel = new T.Group();
  jewel.position.y = 5.025;
  root.add(jewel);
  function mesh(parent, geometry, material) {
    const obj = new T.Mesh(geometry, material);
    parent.add(obj);
    return obj;
  }
  // Different facet colours stay legible even when the city is lit from behind.
  const crystal = new T.OctahedronGeometry(1).scale(.325, .684, .325);
  const colours = [];
  const positions = crystal.attributes.position;
  for (let i = 0; i < positions.count; i += 3) {
    let x = 0, z = 0;
    for (let k = i; k < i + 3; k++) {
      x += positions.getX(k);
      z += positions.getZ(k);
    }
    for (let k = i; k < i + 3; k++) {
      const y = positions.getY(k);
      const color = y > 0 ? 0xeeffff : y < 0 ? 0xb969ff :
        x * z > 0 ? 0x21ddff : 0x4279ff;
      colours.push(...new T.Color(color).multiplyScalar(y > 0 ? 3 : 1.45).toArray());
    }
  }
  crystal.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  mesh(jewel, crystal, new T.MeshBasicMaterial({ vertexColors: true }));
  const cage = new T.OctahedronGeometry(1).scale(.41, .738, .41);
  jewel.add(new T.LineSegments(new T.EdgesGeometry(cage),
    new T.LineBasicMaterial({ color: 0x91faff, transparent: true, opacity: .88 })));
  cage.dispose();
  const arcs = [];
  function orbit(y, radius, tilt, speed, colour) {
    const axis = new T.Group();
    axis.position.y = y;
    axis.rotation.z = tilt;
    root.add(axis);
    const track = new T.Group();
    axis.add(track);
    mesh(track, hoop(radius, .008), colour);
    for (let i = 0; i < 3; i++) {
      const blade = mesh(track, hoop(radius, .022, .75 - i * .13), i ? colour : white);
      blade.rotation.y = i * tau / 3;
    }
    const bead = mesh(track, new T.OctahedronGeometry(.052), white);
    bead.position.x = radius;
    arcs.push({track, speed});
  }
  orbit(4.39, .588, -.12, -.57, violet);
  orbit(4.64, .76, .13, .49, ice);
  orbit(5.43, .485, -.09, -.68, violet);
  glow(root, 0, 4.09, 0, '#26efff', 1.55, .72);
  glow(jewel, 0, 0, 0, '#3985ff', 2.38, .48);
  glow(jewel, 0, .26, 0, '#45ffff', 1.48, .44);
  glow(jewel, 0, .713, 0, '#b3ffff', .46, .89);
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    glow(stage, Math.sin(a) * .47, 2.12, Math.cos(a) * .47, '#21caff', .8, .26);
  }
  return seconds => {
    jewel.position.y = 5.025 + Math.sin(seconds * 1.86) * .036;
    jewel.rotation.y = seconds * .78;
    for (const {track, speed} of arcs) track.rotation.y = seconds * speed;
  };
}
