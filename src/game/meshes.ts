import * as THREE from 'three';
import {
  getAsphaltTextures,
  getBiomeBarrelTextures,
  getBiomeCourtyardTextures,
  getBiomeFloorTextures,
  getBiomeRoadTextures,
  getBiomeSkyTexture,
  getCourtyardTextures,
  getGlowSpriteTexture,
  getLavaPitTexture,
  getRoadCrackTexture,
  getSandTextures,
  getShadowBlobTexture,
  getSunsetEnvTexture
} from './textures';
import type { PlanetBiome, PlanetId } from './campaign';
import type { BarrelReward, GateOp, TrapKind, WeaponKind } from './types';

const MAT = {
  marineArmor: new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.36,
    metalness: 0.44
  }),
  marineAccent: new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.28,
    metalness: 0.38
  }),
  undersuit: new THREE.MeshStandardMaterial({
    color: 0x1b212c,
    roughness: 0.72,
    metalness: 0.2
  }),
  visorCyan: new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.45,
    roughness: 0.12,
    metalness: 0.6
  }),
  amberGlow: new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.18
  }),
  violetGlow: new THREE.MeshStandardMaterial({
    color: 0xe879f9,
    emissive: 0xc026d3,
    emissiveIntensity: 1.55,
    roughness: 0.15
  }),

  droidMetal: new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.34,
    metalness: 0.78
  }),
  droidCrimson: new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.3,
    metalness: 0.48
  }),
  visorCrimson: new THREE.MeshStandardMaterial({
    color: 0xff2a2a,
    emissive: 0xef4444,
    emissiveIntensity: 1.7,
    roughness: 0.15
  }),
  bossGoldCore: new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2
  }),

  gunMetal: new THREE.MeshStandardMaterial({ color: 0x181e29, roughness: 0.3, metalness: 0.8 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.86 }),
  motoBody: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.66 }),
  motoCobalt: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.22, metalness: 0.52 }),
  windshield: new THREE.MeshStandardMaterial({
    color: 0x0c4a6e,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.78
  }),
  tire: new THREE.MeshStandardMaterial({ color: 0x141417, roughness: 0.86 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.65 }),
  hoopMetal: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 }),
  drumCap: new THREE.MeshStandardMaterial({ color: 0x272e3a, roughness: 0.42, metalness: 0.72 }),
  guardrail: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.68 }),
  hazardRed: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x8a919c, roughness: 0.88 }),
  bridgeWall: new THREE.MeshStandardMaterial({ color: 0x3f4652, roughness: 0.78, metalness: 0.25 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.92, flatShading: true })
};

export function createContactShadow(radius: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getShadowBlobTexture(),
    transparent: true,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.018;
  return mesh;
}

export interface EnvironmentRig {
  group: THREE.Group;
  applyBiome: (biome: PlanetBiome) => void;
  setMode: (mode: 'runner' | 'siege' | 'defense' | 'td' | 'space' | 'landing', isCitadel?: boolean) => void;
  dispose: () => void;
  updateScroll: (distanceDelta: number) => void;
  updateAmbient: (dt: number) => void;
}

export function createEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): EnvironmentRig {
  const group = new THREE.Group();

  const sunsetTex = getSunsetEnvTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromEquirectangular(sunsetTex).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.88;

  // Atmospheric 3D sky dome
  const skyMat = new THREE.MeshBasicMaterial({
    map: sunsetTex,
    side: THREE.BackSide,
    depthWrite: false
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(130, 24, 16), skyMat);
  skyDome.position.set(0, -10, -35);
  group.add(skyDome);

  const hemi = new THREE.HemisphereLight(0xdbeafe, 0xc99663, 0.82);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d4, 2.2);
  sun.position.set(-15, 24, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -15;
  sun.shadow.camera.right = 15;
  sun.shadow.camera.top = 38;
  sun.shadow.camera.bottom = -20;
  sun.shadow.bias = -0.0004;
  group.add(sun);

  // Wind-rippled desert canyon floor (runner outer floor)
  const sandTex = getSandTextures();
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex.map,
    bumpMap: sandTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.94,
    metalness: 0.0
  });
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(190, 230), sandMat);
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -1.6, -58);
  sand.receiveShadow = true;
  group.add(sand);

  // Runner-only highway bridge & roadside props
  const runnerGroup = new THREE.Group();
  group.add(runnerGroup);

  const dropShadowMat = new THREE.MeshBasicMaterial({
    color: 0x3b2614,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  });
  for (const x of [-6.4, 6.4]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 200), dropShadowMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, -1.58, -58);
    runnerGroup.add(strip);
  }

  // Dark weathered tarmac highway deck
  const roadWidth = 10;
  const roadLength = 200;
  const asphaltTex = getAsphaltTextures();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex.map,
    bumpMap: asphaltTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.84,
    metalness: 0.06
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, roadLength), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -58);
  road.receiveShadow = true;
  runnerGroup.add(road);

  const curbGeo = new THREE.BoxGeometry(0.68, 0.22, roadLength);
  const wallGeo = new THREE.BoxGeometry(0.46, 1.7, roadLength);
  const roadCurbMat = new THREE.MeshStandardMaterial({ color: 0x8a919c, roughness: 0.88 });
  const roadWallMat = new THREE.MeshStandardMaterial({
    color: 0x3f4652,
    roughness: 0.78,
    metalness: 0.25
  });
  const roadGuardrailMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.36,
    metalness: 0.68
  });
  const roadRailTrimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.86
  });
  for (const x of [-5.26, 5.26]) {
    const curb = new THREE.Mesh(curbGeo, roadCurbMat);
    curb.position.set(x, 0.06, -58);
    curb.receiveShadow = true;
    const wall = new THREE.Mesh(wallGeo, roadWallMat);
    wall.position.set(x + Math.sign(x) * 0.1, -0.8, -58);
    runnerGroup.add(curb, wall);
  }

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const sideLineGeo = new THREE.PlaneGeometry(0.18, roadLength);
  for (const x of [-4.55, 4.55]) {
    const line = new THREE.Mesh(sideLineGeo, lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.012, -58);
    runnerGroup.add(line);
  }

  const railGeo = new THREE.BoxGeometry(0.22, 0.3, roadLength);
  const railRibGeo = new THREE.BoxGeometry(0.27, 0.08, roadLength);
  for (const x of [-5.18, 5.18]) {
    const rail = new THREE.Mesh(railGeo, roadGuardrailMat);
    rail.position.set(x, 0.66, -58);
    rail.castShadow = true;
    rail.receiveShadow = true;
    const ribTop = new THREE.Mesh(railRibGeo, roadRailTrimMat);
    ribTop.position.set(x, 0.76, -58);
    const ribBot = new THREE.Mesh(railRibGeo, roadRailTrimMat);
    ribBot.position.set(x, 0.56, -58);
    runnerGroup.add(rail, ribTop, ribBot);
  }

  // Scrolling layer: lane dashes, guardrail posts, armored bridge pylons, and per-planet scenery
  const scrollGroup = new THREE.Group();
  const valkarScrollProps = new THREE.Group();
  const kryosScrollProps = new THREE.Group();
  const pyrosScrollProps = new THREE.Group();
  const nexoScrollProps = new THREE.Group();
  kryosScrollProps.visible = false;
  pyrosScrollProps.visible = false;
  nexoScrollProps.visible = false;
  scrollGroup.add(valkarScrollProps, kryosScrollProps, pyrosScrollProps, nexoScrollProps);

  const pylonAccentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.45,
    roughness: 0.15
  });
  const iceCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.28,
    flatShading: true
  });
  const snowRockMat = new THREE.MeshStandardMaterial({
    color: 0xbfdbfe,
    roughness: 0.84,
    flatShading: true
  });
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.88,
    metalness: 0.18,
    flatShading: true
  });
  const magmaGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    emissive: 0xea580c,
    emissiveIntensity: 1.65,
    roughness: 0.2
  });
  const nexoFrameMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.35,
    metalness: 0.72
  });
  const nexoCyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const nexoVioletMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });

  const dashGeo = new THREE.PlaneGeometry(0.22, 3.2);
  const postGeo = new THREE.BoxGeometry(0.24, 0.9, 0.24);
  const capGeo = new THREE.BoxGeometry(0.32, 0.12, 0.32);
  const reflectorGeo = new THREE.BoxGeometry(0.26, 0.09, 0.16);
  const pylonGeo = new THREE.BoxGeometry(0.44, 2.2, 0.56);
  const pylonLightGeo = new THREE.BoxGeometry(0.08, 0.52, 0.14);
  const rockGeo = new THREE.DodecahedronGeometry(1.2, 0);
  const iceSpireGeo = new THREE.ConeGeometry(0.95, 4.4, 5);
  const basaltCragGeo = new THREE.ConeGeometry(1.25, 4.2, 6);

  const spacing = 7;
  const count = 28;

  for (let i = 0; i < count; i++) {
    const z = -140 + i * spacing;

    const dash = new THREE.Mesh(dashGeo, lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.014, z);
    scrollGroup.add(dash);

    for (const x of [-5.22, 5.22]) {
      const post = new THREE.Mesh(postGeo, roadGuardrailMat);
      post.position.set(x, 0.45, z);
      post.castShadow = true;
      const cap = new THREE.Mesh(capGeo, roadRailTrimMat);
      cap.position.set(x, 0.92, z);
      const reflector = new THREE.Mesh(reflectorGeo, i % 2 === 0 ? pylonAccentMat : lineMat);
      reflector.position.set(x - Math.sign(x) * 0.04, 0.66, z);
      scrollGroup.add(post, cap, reflector);
    }

    // Armored bridge side pylons every 21 units for strong forward speed & sci-fi architecture
    if (i % 3 === 0) {
      for (const sx of [-1, 1]) {
        const pylon = new THREE.Mesh(pylonGeo, roadWallMat);
        pylon.position.set(sx * 5.65, 0.35, z);
        pylon.rotation.z = sx * -0.14;
        pylon.castShadow = true;
        const light = new THREE.Mesh(pylonLightGeo, pylonAccentMat);
        light.position.set(sx * 5.4, 1.05, z);
        light.rotation.z = sx * -0.14;
        scrollGroup.add(pylon, light);
      }
    }

    // --- Valkar-IV Desert Props ---
    if (i % 2 === 0) {
      const side = i % 4 === 0 ? -1 : 1;
      const rock = new THREE.Mesh(rockGeo, MAT.rock);
      rock.scale.set(1.6 + (i % 3) * 0.6, 0.9 + (i % 2) * 0.5, 1.3);
      rock.position.set(side * (12.8 + (i % 3) * 3.8), -1.05, z);
      rock.rotation.y = i * 0.9;
      rock.castShadow = true;
      rock.receiveShadow = true;
      valkarScrollProps.add(rock);
    }

    if (i % 4 === 1) {
      const side = i % 8 === 1 ? -1 : 1;
      const tower = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1.4), MAT.bridgeWall);
      base.position.y = 0.4;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.8, 8), MAT.droidMetal);
      mast.position.y = 2.4;
      mast.castShadow = true;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.16, 0.4, 10), MAT.chrome);
      dish.position.set(0, 3.55, 0.22);
      dish.rotation.x = Math.PI / 3;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), MAT.amberGlow);
      beacon.position.y = 4.35;
      tower.add(base, mast, dish, beacon);
      tower.position.set(side * (13.2 + (i % 3) * 3.2), -1.6, z + 2);
      tower.rotation.y = side * -0.4;
      valkarScrollProps.add(tower);
    }

    // --- Kryos-9 Glacial Props: 3D Ice Crystal Spires, Glacier Rocks & Cryo Relays ---
    if (i % 2 === 0) {
      const side = i % 4 === 0 ? -1 : 1;
      const cluster = new THREE.Group();
      const mainSpire = new THREE.Mesh(iceSpireGeo, iceCrystalMat);
      mainSpire.position.set(0, 1.5, 0);
      mainSpire.rotation.z = side * 0.14;
      mainSpire.rotation.y = i * 0.7;
      mainSpire.castShadow = true;

      const subSpire = new THREE.Mesh(iceSpireGeo, iceCrystalMat);
      subSpire.scale.set(0.65, 0.68, 0.65);
      subSpire.position.set(side * -0.85, 0.8, 0.5);
      subSpire.rotation.z = side * -0.22;

      const glacierRock = new THREE.Mesh(rockGeo, snowRockMat);
      glacierRock.scale.set(1.4, 0.72, 1.2);
      glacierRock.position.set(0.2, 0.25, -0.4);
      cluster.add(mainSpire, subSpire, glacierRock);
      cluster.position.set(side * (7.8 + (i % 3) * 1.4), -1.6, z);
      kryosScrollProps.add(cluster);
    }

    if (i % 4 === 1) {
      const side = i % 8 === 1 ? -1 : 1;
      const relay = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), snowRockMat);
      plinth.position.y = 0.35;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 3.6, 6), MAT.hoopMetal);
      pylon.position.y = 2.1;
      const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), iceCrystalMat);
      crystalCore.position.y = 4.25;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), MAT.visorCyan);
      glow.position.y = 4.85;
      relay.add(plinth, pylon, crystalCore, glow);
      relay.position.set(side * (8.6 + (i % 3) * 1.3), -1.6, z + 1.5);
      kryosScrollProps.add(relay);
    }

    // --- Pyros-Prime Volcanic Props: Basalt Crags, Magma Stacks & Side Foundry Pylons ---
    if (i % 2 === 0) {
      const side = i % 4 === 0 ? -1 : 1;
      const crag = new THREE.Group();
      const pillar = new THREE.Mesh(basaltCragGeo, basaltMat);
      pillar.scale.set(1.15 + (i % 2) * 0.35, 0.95 + (i % 3) * 0.25, 1.15);
      pillar.position.y = 1.45;
      pillar.rotation.z = side * -0.1;
      pillar.castShadow = true;
      const magmaRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 6, 12), magmaGlowMat);
      magmaRing.rotation.x = Math.PI / 2;
      magmaRing.position.y = 0.2;
      crag.add(pillar, magmaRing);
      crag.position.set(side * (8.0 + (i % 3) * 1.4), -1.6, z);
      pyrosScrollProps.add(crag);
    }

    if (i % 4 === 1) {
      const side = i % 8 === 1 ? -1 : 1;
      const stack = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 1.7), basaltMat);
      base.position.y = 0.45;
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.58, 3.3, 8), MAT.droidMetal);
      chimney.position.y = 2.1;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.38, 8), magmaGlowMat);
      collar.position.y = 3.55;
      stack.add(base, chimney, collar);
      stack.position.set(side * (8.8 + (i % 3) * 1.3), -1.6, z + 1.5);
      pyrosScrollProps.add(stack);
    }

    if (i % 4 === 2) {
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.4, 0.6), MAT.droidMetal);
        post.position.set(sx * 5.85, 1.45, z);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.68), basaltMat);
        cap.position.set(sx * 5.85, 3.22, z);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.24), magmaGlowMat);
        lamp.position.set(sx * 5.56, 2.0, z);
        pyrosScrollProps.add(post, cap, lamp);
      }
    }

    // --- Nexo Zero Orbital Props: Glowing Side Cyber Pylons & Holographic Monoliths ---
    if (i % 4 === 2) {
      for (const sx of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.44, 3.6, 0.48), nexoFrameMat);
        col.position.set(sx * 5.85, 1.55, z);
        col.rotation.z = sx * -0.1;
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 2.8, 0.18),
          i % 8 === 2 ? nexoCyanMat : nexoVioletMat
        );
        strip.position.set(sx * 5.62, 1.6, z);
        strip.rotation.z = sx * -0.1;
        nexoScrollProps.add(col, strip);
      }
    }

    if (i % 3 === 1) {
      const side = i % 6 === 1 ? -1 : 1;
      const mono = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.8, 1.5), nexoFrameMat);
      body.position.y = 2.4;
      mono.add(body);
      for (const ry of [1.4, 2.9, 4.3]) {
        const ring = new THREE.Mesh(
          new THREE.BoxGeometry(1.68, 0.18, 1.68),
          ry === 2.9 ? nexoVioletMat : nexoCyanMat
        );
        ring.position.y = ry;
        mono.add(ring);
      }
      mono.position.set(side * (8.2 + (i % 3) * 1.4), -1.6, z + 1);
      nexoScrollProps.add(mono);
    }
  }
  runnerGroup.add(scrollGroup);

  // Ambient biome particles (snow, volcanic embers, desert dust, orbital data motes)
  const particleCount = 140;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    particlePositions[i * 3] = (Math.random() - 0.5) * 34;
    particlePositions[i * 3 + 1] = 0.5 + Math.random() * 12;
    particlePositions[i * 3 + 2] = -42 + Math.random() * 52;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = new THREE.PointsMaterial({
    size: 0.2,
    map: getGlowSpriteTexture(),
    color: 0xfde68a,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const ambientParticles = new THREE.Points(particleGeo, particleMat);
  group.add(ambientParticles);

  // =========================================================================
  // Siege Military Compound & Fortified City Courtyard (active during 'siege')
  // =========================================================================
  const siegeGroup = new THREE.Group();
  siegeGroup.visible = false;
  group.add(siegeGroup);

  const courtyardTex = getCourtyardTextures();
  const courtyardMat = new THREE.MeshStandardMaterial({
    map: courtyardTex.map,
    bumpMap: courtyardTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.8,
    metalness: 0.14
  });
  const basePlateMat = new THREE.MeshStandardMaterial({
    color: 0x222834,
    roughness: 0.88,
    metalness: 0.18
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1a202c,
    roughness: 0.45,
    metalness: 0.7
  });
  const bunkerWallMat = new THREE.MeshStandardMaterial({
    color: 0x384152,
    roughness: 0.7,
    metalness: 0.32
  });
  const cityTowerMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.5,
    metalness: 0.55
  });
  const cityWindowMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  const crimsonWindowMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const floodlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  // Outer military compound apron so no desert canyon road peeks alongside the base
  const compoundApron = new THREE.Mesh(new THREE.PlaneGeometry(80, 96), basePlateMat);
  compoundApron.rotation.x = -Math.PI / 2;
  compoundApron.position.set(0, -0.04, -24);
  compoundApron.receiveShadow = true;
  siegeGroup.add(compoundApron);

  // Armored concrete courtyard assault deck leading straight into the fortress gate
  const courtyardDeck = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 36), courtyardMat);
  courtyardDeck.rotation.x = -Math.PI / 2;
  courtyardDeck.position.set(0, 0.0, -4.5);
  courtyardDeck.receiveShadow = true;
  siegeGroup.add(courtyardDeck);

  // Inner base apron behind the fortress wall (-18 to -55)
  const innerBaseDeck = new THREE.Mesh(new THREE.PlaneGeometry(54, 42), basePlateMat);
  innerBaseDeck.rotation.x = -Math.PI / 2;
  innerBaseDeck.position.set(0, 0.01, -38);
  innerBaseDeck.receiveShadow = true;
  siegeGroup.add(innerBaseDeck);

  // Integrated flanking concrete perimeter blast-walls connecting directly to Bastion at z = -17.5
  for (const sx of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.38, 34), MAT.concrete);
    curb.position.set(sx * 5.75, 0.19, -3.5);
    curb.receiveShadow = true;

    const blastWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.75, 29), bunkerWallMat);
    blastWall.position.set(sx * 6.45, 1.38, -4.0);
    blastWall.castShadow = true;
    blastWall.receiveShadow = true;

    const wallTrim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 29), MAT.guardrail);
    wallTrim.position.set(sx * 6.45, 2.8, -4.0);

    // Outer raised industrial compound terrace on both sides
    const flankTerrace = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.4, 34), darkSteelMat);
    flankTerrace.position.set(sx * 11.4, 0.7, -6.0);
    flankTerrace.receiveShadow = true;

    siegeGroup.add(curb, blastWall, wallTrim, flankTerrace);

    // Armored wall buttresses, floodlight pylons, and courtyard bunker bays
    for (const zPos of [-13.5, -5.5, 2.5]) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.9, 1.2), darkSteelMat);
      buttress.position.set(sx * 5.65, 1.45, zPos);
      buttress.castShadow = true;

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 1.4, 0.3),
        zPos < 0 ? MAT.visorCrimson : MAT.visorCyan
      );
      strip.position.set(sx * 5.18, 1.5, zPos);

      // Tall perimeter floodlight mast overlooking the battlefield
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.8, 8), MAT.droidMetal);
      mast.position.set(sx * 6.8, 3.6, zPos);
      const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.6), darkSteelMat);
      lampHousing.position.set(sx * 6.4, 5.9, zPos);
      lampHousing.rotation.z = sx * 0.45;
      const lampLens = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.28), floodlightMat);
      lampLens.position.set(sx * 6.18, 5.78, zPos);
      lampLens.rotation.y = sx * -Math.PI / 2;

      siegeGroup.add(buttress, strip, mast, lampHousing, lampLens);
    }

    // Side compound props: fuel silos & armored cargo containers
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.6, 12), MAT.guardrail);
    silo.position.set(sx * 9.4, 3.2, -10.5);
    const siloBand = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.35, 12), MAT.hazardRed);
    siloBand.position.set(sx * 9.4, 3.8, -10.5);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 4.2), bunkerWallMat);
    crate.position.set(sx * 9.4, 2.15, -2.5);
    siegeGroup.add(silo, siloBand, crate);
  }

  // ---- Skyline A: Normal City Military Base Compound (behind BASTION_Z) ----
  const outpostSkyline = new THREE.Group();
  siegeGroup.add(outpostSkyline);

  // Rear perimeter fortress wall enclosing the base
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(36, 4.5, 2.2), bunkerWallMat);
  rearWall.position.set(0, 2.25, -42);
  outpostSkyline.add(rearWall);

  // Twin Military Hangars flanking the inner compound
  for (const sx of [-8.2, 8.2]) {
    const hangarBody = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 10.5), darkSteelMat);
    hangarBody.position.set(sx, 2.1, -28.5);
    const hangarRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 10.6, 12, 1, false, 0, Math.PI),
      MAT.guardrail
    );
    hangarRoof.rotation.z = Math.PI / 2;
    hangarRoof.rotation.y = Math.PI / 2;
    hangarRoof.position.set(sx, 4.2, -28.5);
    const hangarLight = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 0.2), cityWindowMat);
    hangarLight.position.set(sx, 3.2, -23.15);
    outpostSkyline.add(hangarBody, hangarRoof, hangarLight);
  }

  // Central Command Bunker & Comm/Radar Tower visible behind the Outpost gate
  const cmdBunker = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.4, 6.5), bunkerWallMat);
  cmdBunker.position.set(-1.5, 2.7, -33.5);
  const cmdRoof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.4, 5.0), darkSteelMat);
  cmdRoof.position.set(-1.5, 6.0, -33.5);
  const cmdSlit = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.32, 0.25), cityWindowMat);
  cmdSlit.position.set(-1.5, 5.8, -30.9);

  const radarPylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9.8, 1.8), darkSteelMat);
  radarPylon.position.set(5.4, 4.9, -35.5);
  const radarDish = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.35, 0.65, 12), MAT.chrome);
  radarDish.position.set(5.4, 10.1, -34.6);
  radarDish.rotation.x = Math.PI / 3;
  const radarBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), MAT.visorCrimson);
  radarBeacon.position.set(5.4, 10.9, -35.5);

  // Fuel storage tanks on rear left
  for (const [tx, tz] of [
    [-12.5, -36.5],
    [-12.5, -40.5]
  ]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 5.2, 14), MAT.concrete);
    tank.position.set(tx, 2.6, tz);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.45, 14), MAT.hazardRed);
    band.position.set(tx, 4.0, tz);
    outpostSkyline.add(tank, band);
  }
  outpostSkyline.add(cmdBunker, cmdRoof, cmdSlit, radarPylon, radarDish, radarBeacon);

  // ---- Skyline B: Main City / Ciudadela Urban Fortress Skyline ----
  const citadelSkyline = new THREE.Group();
  citadelSkyline.visible = false;
  siegeGroup.add(citadelSkyline);

  // Outer city wall towers & heavy sky-bridge behind the Citadel gate
  const citySpecs: Array<[number, number, number, number, number, boolean]> = [
    [-13.5, -27, 5.2, 11.5, 5.2, false],
    [-8.0, -31, 4.8, 14.5, 4.8, true],
    [8.2, -30, 5.0, 15.0, 5.0, true],
    [13.8, -26, 4.8, 10.8, 4.8, false],
    [-4.6, -40, 6.0, 19.5, 5.5, true],
    [4.6, -41, 6.2, 21.0, 5.5, true],
    [0, -48, 7.6, 25.0, 6.5, true],
    [-13.0, -43, 6.0, 16.0, 6.0, false],
    [13.2, -44, 6.0, 17.5, 6.0, false]
  ];

  for (const [bx, bz, bw, bh, bd, accent] of citySpecs) {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), cityTowerMat);
    bldg.position.set(bx, bh / 2, bz);
    citadelSkyline.add(bldg);

    // Crown parapet & spire antenna
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 1.1, bd * 0.72), darkSteelMat);
    parapet.position.set(bx, bh + 0.55, bz);
    citadelSkyline.add(parapet);

    if (accent) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 3.6, 8), MAT.droidMetal);
      spire.position.set(bx, bh + 2.8, bz);
      const spireTip = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), MAT.visorCrimson);
      spireTip.position.set(bx, bh + 4.7, bz);
      citadelSkyline.add(spire, spireTip);
    }

    // Lit city floor / window strips facing forward
    const stripRows = Math.floor(bh / 3.2);
    for (let r = 1; r <= stripRows; r++) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.78, 0.24, 0.14),
        r % 3 === 0 ? crimsonWindowMat : cityWindowMat
      );
      win.position.set(bx, r * 2.8, bz + bd / 2 + 0.05);
      citadelSkyline.add(win);
    }
  }

  // Elevated armored sky-bridge spanning upper Citadel towers
  const skyBridge = new THREE.Mesh(new THREE.BoxGeometry(19, 1.5, 2.2), darkSteelMat);
  skyBridge.position.set(0, 10.5, -31);
  const skyBridgeGlow = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.22, 0.2), crimsonWindowMat);
  skyBridgeGlow.position.set(0, 10.5, -29.85);
  citadelSkyline.add(skyBridge, skyBridgeGlow);

  // Planet-specific Siege Compound flank architecture
  const kryosSiegeProps = new THREE.Group();
  const pyrosSiegeProps = new THREE.Group();
  const nexoSiegeProps = new THREE.Group();
  kryosSiegeProps.visible = false;
  pyrosSiegeProps.visible = false;
  nexoSiegeProps.visible = false;
  siegeGroup.add(kryosSiegeProps, pyrosSiegeProps, nexoSiegeProps);

  for (const sx of [-1, 1]) {
    for (const sz of [-19, -27, -35]) {
      // Kryos glacial crystal spires overlooking the base
      const kSpire = new THREE.Mesh(new THREE.ConeGeometry(1.6, 8.2, 5), iceCrystalMat);
      kSpire.position.set(sx * 12.8, 4.1, sz);
      kSpire.rotation.z = sx * 0.14;
      kryosSiegeProps.add(kSpire);

      // Pyros volcanic foundry exhaust stacks
      const pStack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.3, 8.8, 8), basaltMat);
      pStack.position.set(sx * 12.8, 4.4, sz);
      const pRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.18, 6, 14), magmaGlowMat);
      pRing.rotation.x = Math.PI / 2;
      pRing.position.set(sx * 12.8, 7.6, sz);
      pyrosSiegeProps.add(pStack, pRing);

      // Nexo cyber neon obelisks
      const nMono = new THREE.Mesh(new THREE.BoxGeometry(2.1, 10.5, 2.1), nexoFrameMat);
      nMono.position.set(sx * 12.8, 5.25, sz);
      const nBand = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.35, 2.3),
        sz === -27 ? nexoVioletMat : nexoCyanMat
      );
      nBand.position.set(sx * 12.8, 7.4, sz);
      nexoSiegeProps.add(nMono, nBand);
    }
  }

  scene.add(group);
  scene.background = new THREE.Color(0xe6be8a);
  scene.fog = new THREE.Fog(0xe6be8a, 42, 94);

  let activeBiome: PlanetBiome | null = null;
  let activeMode: 'runner' | 'siege' | 'defense' | 'td' | 'space' | 'landing' = 'runner';
  let activeIsCitadel = false;
  let activeFloorTex = sandTex;
  let activeRoadTex = asphaltTex;
  let ambientClock = 0;

  const applyPlanetMaterials = (planetId: PlanetId) => {
    valkarScrollProps.visible = planetId === 'valkar';
    kryosScrollProps.visible = planetId === 'kryos';
    pyrosScrollProps.visible = planetId === 'pyros';
    nexoScrollProps.visible = planetId === 'nexo';
    kryosSiegeProps.visible = planetId === 'kryos';
    pyrosSiegeProps.visible = planetId === 'pyros';
    nexoSiegeProps.visible = planetId === 'nexo';

    const skyTex = getBiomeSkyTexture(planetId);
    if (skyMat.map !== skyTex) {
      skyMat.map = skyTex;
      skyMat.needsUpdate = true;
    }

    const roadTex = getBiomeRoadTextures(planetId);
    activeRoadTex = roadTex;
    roadMat.map = roadTex.map;
    roadMat.bumpMap = roadTex.bumpMap;
    roadMat.emissiveMap = roadTex.emissiveMap ?? null;

    const cTex = getBiomeCourtyardTextures(planetId);
    courtyardMat.map = cTex.map;
    courtyardMat.bumpMap = cTex.bumpMap;
    courtyardMat.needsUpdate = true;

    const floorTex = getBiomeFloorTextures(planetId);
    activeFloorTex = floorTex;
    sandMat.map = floorTex.map;
    sandMat.bumpMap = floorTex.bumpMap;
    sandMat.emissiveMap = floorTex.emissiveMap ?? null;
    if (planetId === 'pyros') {
      sandMat.emissive.setHex(0xff6b22);
      sandMat.emissiveIntensity = 0.92;
      sandMat.roughness = 0.72;
      sandMat.metalness = 0.14;
      roadMat.emissive.setHex(0x000000);
      roadMat.emissiveIntensity = 0;
      roadMat.roughness = 0.8;
      roadCurbMat.color.setHex(0x2e2321);
      roadWallMat.color.setHex(0x1c1413);
      roadGuardrailMat.color.setHex(0x453430);
      roadRailTrimMat.color.setHex(0xf97316);
      lineMat.color.setHex(0xfdba74);
      pylonAccentMat.color.setHex(0xfb923c);
      pylonAccentMat.emissive.setHex(0xf97316);
      particleMat.color.setHex(0xfb923c);
      particleMat.size = 0.26;
      particleMat.opacity = 0.88;
      basePlateMat.color.setHex(0x1d1413);
      bunkerWallMat.color.setHex(0x38231e);
      cityTowerMat.color.setHex(0x1a100e);
      cityWindowMat.color.setHex(0xf97316);
      crimsonWindowMat.color.setHex(0xfbbf24);
      floodlightMat.color.setHex(0xfdba74);
    } else if (planetId === 'kryos') {
      sandMat.emissive.setHex(0x000000);
      sandMat.emissiveIntensity = 0;
      sandMat.roughness = 0.62;
      sandMat.metalness = 0.08;
      roadMat.emissive.setHex(0x000000);
      roadMat.emissiveIntensity = 0;
      roadMat.roughness = 0.52;
      roadCurbMat.color.setHex(0xbfe2fa);
      roadWallMat.color.setHex(0x334e68);
      roadGuardrailMat.color.setHex(0x7dd3fc);
      roadRailTrimMat.color.setHex(0xe0f2fe);
      lineMat.color.setHex(0xe0f2fe);
      pylonAccentMat.color.setHex(0x7dd3fc);
      pylonAccentMat.emissive.setHex(0x0ea5e9);
      particleMat.color.setHex(0xf0f9ff);
      particleMat.size = 0.24;
      particleMat.opacity = 0.84;
      basePlateMat.color.setHex(0x1e2c3d);
      bunkerWallMat.color.setHex(0x3b5169);
      cityTowerMat.color.setHex(0x142233);
      cityWindowMat.color.setHex(0x7dd3fc);
      crimsonWindowMat.color.setHex(0x38bdf8);
      floodlightMat.color.setHex(0xe0f2fe);
    } else if (planetId === 'nexo') {
      sandMat.emissive.setHex(0x7c3aed);
      sandMat.emissiveIntensity = 0.72;
      sandMat.roughness = 0.36;
      sandMat.metalness = 0.55;
      roadMat.emissive.setHex(0x6366f1);
      roadMat.emissiveIntensity = 0.85;
      roadMat.roughness = 0.35;
      roadCurbMat.color.setHex(0x1e1b4b);
      roadWallMat.color.setHex(0x0f1026);
      roadGuardrailMat.color.setHex(0x312e81);
      roadRailTrimMat.color.setHex(0x22d3ee);
      lineMat.color.setHex(0x67e8f9);
      pylonAccentMat.color.setHex(0xe879f9);
      pylonAccentMat.emissive.setHex(0xa855f7);
      particleMat.color.setHex(0xc084fc);
      particleMat.size = 0.22;
      particleMat.opacity = 0.78;
      basePlateMat.color.setHex(0x0d1024);
      bunkerWallMat.color.setHex(0x231f47);
      cityTowerMat.color.setHex(0x0b0e20);
      cityWindowMat.color.setHex(0xc084fc);
      crimsonWindowMat.color.setHex(0x22d3ee);
      floodlightMat.color.setHex(0xe879f9);
    } else {
      sandMat.emissive.setHex(0x000000);
      sandMat.emissiveIntensity = 0;
      sandMat.roughness = 0.94;
      sandMat.metalness = 0.0;
      roadMat.emissive.setHex(0x000000);
      roadMat.emissiveIntensity = 0;
      roadMat.roughness = 0.84;
      roadCurbMat.color.setHex(0x8a919c);
      roadWallMat.color.setHex(0x3f4652);
      roadGuardrailMat.color.setHex(0x64748b);
      roadRailTrimMat.color.setHex(0xcbd5e1);
      lineMat.color.setHex(0xf8fafc);
      pylonAccentMat.color.setHex(0x38bdf8);
      pylonAccentMat.emissive.setHex(0x0ea5e9);
      particleMat.color.setHex(0xfde68a);
      particleMat.size = 0.16;
      particleMat.opacity = 0.36;
      basePlateMat.color.setHex(0x222834);
      bunkerWallMat.color.setHex(0x384152);
      cityTowerMat.color.setHex(0x161b26);
      cityWindowMat.color.setHex(0xfb923c);
      crimsonWindowMat.color.setHex(0xef4444);
      floodlightMat.color.setHex(0xfef08a);
    }
    sandMat.needsUpdate = true;
    roadMat.needsUpdate = true;
  };

  const syncAtmosphere = () => {
    const planetId = activeBiome?.id ?? 'valkar';
    const fogCol = activeBiome ? activeBiome.fogColor : 0xe6be8a;
    const isSpace = activeMode === 'space';
    skyDome.visible = !isSpace;
    ambientParticles.visible = !isSpace;

    if (isSpace) {
      scene.background = new THREE.Color(0x030712);
      scene.fog = new THREE.Fog(0x030712, 48, 130);
      hemi.color.setHex(0x93c5fd);
      hemi.groundColor.setHex(0x0f172a);
      hemi.intensity = 0.72;
      sun.color.setHex(0xf8fafc);
      sun.intensity = 2.05;
      return;
    }

    if (activeMode === 'runner' || activeMode === 'landing') {
      scene.background = new THREE.Color(fogCol);
      scene.fog =
        planetId === 'kryos'
          ? new THREE.Fog(0xb8dcf5, 58, 128)
          : new THREE.Fog(fogCol, 44, 98);
      if (planetId === 'kryos') {
        hemi.color.setHex(0xe0f2fe);
        hemi.groundColor.setHex(0x38bdf8);
        hemi.intensity = 0.82;
        sun.color.setHex(0xf0f9ff);
        sun.intensity = 1.85;
      } else if (planetId === 'pyros') {
        hemi.color.setHex(0xfdba74);
        hemi.groundColor.setHex(0x7c2d12);
        hemi.intensity = 0.78;
        sun.color.setHex(0xffedd5);
        sun.intensity = 2.15;
      } else if (planetId === 'nexo') {
        hemi.color.setHex(0xc4b5fd);
        hemi.groundColor.setHex(0x1e1b4b);
        hemi.intensity = 0.85;
        sun.color.setHex(0xe0f2fe);
        sun.intensity = 1.95;
      } else {
        hemi.color.setHex(0xdbeafe);
        hemi.groundColor.setHex(0xc99663);
        hemi.intensity = 0.82;
        sun.color.setHex(0xfff0d4);
        sun.intensity = 2.2;
      }
      roadMat.color.setHex(0xffffff);
      skyMat.color.setHex(0xffffff);
      sandMat.color.setHex(0xffffff);
      return;
    }

    if (activeMode === 'defense' || activeMode === 'td') {
      const baseHue = new THREE.Color(fogCol);
      const defenseSky = new THREE.Color(0x16243b).lerp(baseHue, 0.25);
      scene.background = defenseSky;
      scene.fog = new THREE.Fog(defenseSky.getHex(), 34, 92);
      hemi.intensity = 0.74;
      sun.intensity = 1.95;
      skyMat.color.copy(defenseSky);
      sandMat.color.setHex(0xb8c2d0);
      roadMat.color.setHex(0xd4dce6);
      return;
    }

    // Distinct dramatic backdrop atmosphere during Military Base / City Siege combat
    const baseHue = new THREE.Color(fogCol);
    const siegeSky = activeIsCitadel
      ? new THREE.Color(0x28101c).lerp(baseHue, 0.16)
      : new THREE.Color(0x1b2434).lerp(baseHue, 0.2);

    scene.background = siegeSky;
    scene.fog = new THREE.Fog(siegeSky.getHex(), 26, 74);
    hemi.intensity = activeIsCitadel ? 0.56 : 0.65;
    sun.intensity = activeIsCitadel ? 1.75 : 1.9;
    skyMat.color.copy(siegeSky);
    courtyardMat.color.setHex(0xffffff);
  };

  let scrollAccum = 0;
  return {
    group,
    applyBiome(biome: PlanetBiome) {
      activeBiome = biome;
      applyPlanetMaterials(biome.id);
      syncAtmosphere();
    },
    setMode(mode: 'runner' | 'siege' | 'defense' | 'td' | 'space' | 'landing', isCitadel = false) {
      activeMode = mode;
      activeIsCitadel = isCitadel;
      sand.visible = mode !== 'space' && mode !== 'td';
      runnerGroup.visible = mode === 'runner' || mode === 'defense';
      siegeGroup.visible = mode === 'siege';
      outpostSkyline.visible = !isCitadel;
      citadelSkyline.visible = isCitadel;
      syncAtmosphere();
    },
    updateScroll(distanceDelta: number) {
      scrollAccum = (scrollAccum + distanceDelta) % spacing;
      scrollGroup.position.z = scrollAccum;
      const roadOffsetStep = (distanceDelta * 14) / roadLength;
      const floorRepeat = activeBiome?.id === 'kryos' || activeBiome?.id === 'valkar' || !activeBiome ? 20 : 18;
      const sandOffsetStep = (distanceDelta * floorRepeat) / 230;
      activeRoadTex.map.offset.y += roadOffsetStep;
      activeRoadTex.bumpMap.offset.y += roadOffsetStep;
      if (activeRoadTex.emissiveMap) {
        activeRoadTex.emissiveMap.offset.y += roadOffsetStep;
      }
      activeFloorTex.map.offset.y += sandOffsetStep;
      activeFloorTex.bumpMap.offset.y += sandOffsetStep;
      if (activeFloorTex.emissiveMap) {
        activeFloorTex.emissiveMap.offset.y += sandOffsetStep;
      }
    },
    updateAmbient(dt: number) {
      ambientClock += dt;
      const pid = activeBiome?.id ?? 'valkar';
      const arr = particleGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        const ix = i * 3;
        if (pid === 'kryos') {
          arr[ix] += Math.sin(ambientClock * 1.4 + i) * dt * 1.1;
          arr[ix + 1] -= dt * 3.8;
          arr[ix + 2] += dt * 4.5;
          if (arr[ix + 1] < 0.3) arr[ix + 1] = 12.5;
          if (arr[ix + 2] > 10) arr[ix + 2] = -42;
        } else if (pid === 'pyros') {
          arr[ix] += Math.cos(ambientClock * 1.8 + i) * dt * 0.9;
          arr[ix + 1] += dt * 3.1;
          arr[ix + 2] += dt * 2.4;
          if (arr[ix + 1] > 12.8) arr[ix + 1] = 0.4;
          if (arr[ix + 2] > 10) arr[ix + 2] = -42;
        } else if (pid === 'nexo') {
          arr[ix + 1] += dt * 1.5;
          arr[ix + 2] += dt * 6.5;
          if (arr[ix + 1] > 12.5) arr[ix + 1] = 0.5;
          if (arr[ix + 2] > 10) arr[ix + 2] = -42;
        } else {
          arr[ix] += dt * 2.1;
          arr[ix + 2] += dt * 4.0;
          if (arr[ix] > 17) arr[ix] = -17;
          if (arr[ix + 2] > 10) arr[ix + 2] = -42;
        }
      }
      particleGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      envTex.dispose();
      pmrem.dispose();
    }
  };
}

export function createSciFiWeaponMesh(kind: WeaponKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'twin') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.48), MAT.gunMetal);
    const bL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.36, 8), MAT.chrome);
    bL.rotation.x = Math.PI / 2;
    bL.position.set(-0.045, 0.02, -0.38);
    const bR = bL.clone();
    bR.position.x = 0.045;
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.28), MAT.visorCyan);
    coil.position.set(0, 0.06, -0.14);
    g.add(body, bL, bR, coil);
  } else if (kind === 'shotgun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.56), MAT.gunMetal);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.34), MAT.marineArmor);
    shroud.position.set(0, 0.02, -0.28);
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.24), MAT.amberGlow);
    cell.position.set(0, 0.075, -0.1);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.12), MAT.chrome);
    muzzle.position.set(0, 0.02, -0.48);
    g.add(body, shroud, cell, muzzle);
  } else if (kind === 'minigun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.4), MAT.gunMetal);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), MAT.amberGlow);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, -0.1, -0.04);
    const barrelCluster = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.54, 6), MAT.chrome);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(ang) * 0.048, Math.sin(ang) * 0.048, -0.44);
      barrelCluster.add(b);
    }
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 12), MAT.gold);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.set(0, 0.01, -0.58);
    g.add(body, drum, barrelCluster, clamp);
  } else if (kind === 'laser') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.62), MAT.motoCobalt);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.52), MAT.chrome);
    railTop.position.set(0, 0.075, -0.34);
    const railBot = railTop.clone();
    railBot.position.y = -0.025;
    const plasmaCore = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.56), MAT.violetGlow);
    plasmaCore.position.set(0, 0.025, -0.3);
    g.add(body, railTop, railBot, plasmaCore);
  } else {
    // rifle & moto carbine
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.125, 0.56), MAT.gunMetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.34, 8), MAT.chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.4);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.032, 0.42), MAT.visorCyan);
    rail.position.set(0, 0.052, -0.14);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.055, 0.12), MAT.gunMetal);
    optic.position.set(0, 0.092, -0.02);
    g.add(receiver, barrel, rail, optic);
  }

  return g;
}

export interface SoldierRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  gunGroup: THREE.Group;
  setWeapon: (kind: WeaponKind) => void;
  recoil: number;
}

export interface SoldierOptions {
  team: 'player' | 'enemy' | 'boss';
  withGun?: boolean;
}

function buildSciFiMarine(withGun: boolean): SoldierRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  root.add(createContactShadow(0.45));

  const makeLeg = (x: number): { hip: THREE.Group; shinPivot: THREE.Group } => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.42, 10), MAT.undersuit);
    thigh.position.y = -0.21;
    thigh.castShadow = true;

    const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.16), MAT.marineArmor);
    thighPlate.position.set(Math.sign(x) * 0.02, -0.2, 0);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.42, 0);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.15), MAT.chrome);
    knee.position.set(0, 0, -0.03);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.06, 0.38, 10), MAT.marineArmor);
    shin.position.y = -0.2;
    shin.castShadow = true;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.11, 0.27), MAT.droidMetal);
    boot.position.set(0, -0.385, -0.045);
    boot.castShadow = true;

    shinPivot.add(knee, shin, boot);
    legPivot.add(thigh, thighPlate, shinPivot);
    return { hip: legPivot, shinPivot };
  };

  const leftLegRig = makeLeg(-0.135);
  const rightLegRig = makeLeg(0.135);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  const leftShin = leftLegRig.shinPivot;
  const rightShin = rightLegRig.shinPivot;

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.24), MAT.undersuit);
  pelvis.position.set(0, 0.9, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.065, 0.26), MAT.gunMetal);
  belt.position.set(0, 0.96, 0);

  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.155, 0.28, 10), MAT.undersuit);
  abdomen.position.set(0, 1.09, 0);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.27), MAT.marineArmor);
  chest.position.set(0, 1.32, -0.01);
  chest.castShadow = true;

  const chestAccent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.04), MAT.marineAccent);
  chestAccent.position.set(0, 1.34, -0.145);

  const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.03), MAT.visorCyan);
  chestCore.position.set(0, 1.35, -0.165);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.15), MAT.marineArmor);
  pack.position.set(0, 1.3, 0.19);
  pack.castShadow = true;
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.22, 8), MAT.visorCyan);
  cell.position.set(0, 1.3, 0.27);

  const pauldronGeo = new THREE.BoxGeometry(0.16, 0.14, 0.22);
  const pStripGeo = new THREE.BoxGeometry(0.17, 0.03, 0.14);
  const shL = new THREE.Mesh(pauldronGeo, MAT.marineAccent);
  shL.position.set(-0.27, 1.44, 0);
  shL.rotation.z = 0.25;
  const shLStrip = new THREE.Mesh(pStripGeo, MAT.visorCyan);
  shLStrip.position.set(-0.28, 1.47, 0);
  shLStrip.rotation.z = 0.25;

  const shR = new THREE.Mesh(pauldronGeo, MAT.marineAccent);
  shR.position.set(0.27, 1.44, 0);
  shR.rotation.z = -0.25;
  const shRStrip = new THREE.Mesh(pStripGeo, MAT.visorCyan);
  shRStrip.position.set(0.28, 1.47, 0);
  shRStrip.rotation.z = -0.25;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 8), MAT.undersuit);
  neck.position.set(0, 1.51, 0);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.64, 0);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.22, 0.24), MAT.marineArmor);
  skull.castShadow = true;
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.26), MAT.marineAccent);
  crest.position.set(0, 0.115, 0.01);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.14), MAT.undersuit);
  jaw.position.set(0, -0.07, -0.06);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.065, 0.06), MAT.visorCyan);
  visor.position.set(0, 0.02, -0.108);

  headGroup.add(skull, crest, jaw, visor);

  const makeArm = (x: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(x, 1.41, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.052, 0.26, 8), MAT.undersuit);
    upper.position.y = -0.13;
    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.11), MAT.marineArmor);
    gauntlet.position.y = -0.35;
    gauntlet.castShadow = true;
    armPivot.add(upper, gauntlet);
    return armPivot;
  };
  const leftArm = makeArm(-0.27);
  leftArm.rotation.x = -0.58;
  leftArm.rotation.z = 0.16;

  const rightArm = makeArm(0.27);
  rightArm.rotation.x = -0.95;
  rightArm.rotation.z = -0.14;

  bodyPivot.add(
    leftLeg,
    rightLeg,
    pelvis,
    belt,
    abdomen,
    chest,
    chestAccent,
    chestCore,
    pack,
    cell,
    shL,
    shLStrip,
    shR,
    shRStrip,
    neck,
    headGroup,
    leftArm,
    rightArm
  );

  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.22, 1.12, -0.3);
  if (withGun) {
    gunGroup.add(createSciFiWeaponMesh('rifle'));
    bodyPivot.add(gunGroup);
  }

  let currentWeapon: WeaponKind = 'rifle';

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftArm,
    rightArm,
    gunGroup,
    setWeapon(kind: WeaponKind) {
      if (!withGun || kind === currentWeapon) return;
      currentWeapon = kind;
      gunGroup.clear();
      gunGroup.add(createSciFiWeaponMesh(kind));
    },
    recoil: 0
  };
}

function buildCombatDroid(): SoldierRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  root.add(createContactShadow(0.45));

  const makeLeg = (x: number): { hip: THREE.Group; shinPivot: THREE.Group } => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.84, 0);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.4, 8), MAT.chrome);
    piston.position.y = -0.2;

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.4, 0);

    const armor = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.14), MAT.droidCrimson);
    armor.position.set(0, -0.15, 0);
    armor.castShadow = true;
    const clawFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), MAT.droidMetal);
    clawFoot.position.set(0, -0.39, -0.04);

    shinPivot.add(armor, clawFoot);
    legPivot.add(piston, shinPivot);
    return { hip: legPivot, shinPivot };
  };
  const leftLegRig = makeLeg(-0.15);
  const rightLegRig = makeLeg(0.15);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  const leftShin = leftLegRig.shinPivot;
  const rightShin = rightLegRig.shinPivot;

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.36, 8), MAT.droidMetal);
  spine.position.set(0, 1.04, 0);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.28), MAT.droidCrimson);
  chassis.position.set(0, 1.32, 0);
  chassis.castShadow = true;

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12), MAT.visorCrimson);
  core.rotation.x = Math.PI / 2;
  core.position.set(0, 1.33, -0.13);

  for (const sx of [-0.3, 0.3]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.24), MAT.droidMetal);
    pylon.position.set(sx, 1.44, 0);
    pylon.rotation.z = Math.sign(sx) * -0.22;
    bodyPivot.add(pylon);
  }

  const sensorHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.25), MAT.droidMetal);
  sensorHead.position.set(0, 1.59, -0.02);
  sensorHead.castShadow = true;
  const scannerVisor = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 0.05), MAT.visorCrimson);
  scannerVisor.position.set(0, 1.6, -0.13);

  const makeDroidArm = (x: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(x, 1.38, 0);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 8), MAT.chrome);
    strut.position.y = -0.14;
    const blaster = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.38), MAT.droidMetal);
    blaster.position.set(0, -0.32, -0.12);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), MAT.visorCrimson);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, -0.32, -0.34);
    armPivot.add(strut, blaster, tip);
    return armPivot;
  };
  const leftArm = makeDroidArm(-0.31);
  leftArm.rotation.x = -0.35;
  const rightArm = makeDroidArm(0.31);
  rightArm.rotation.x = -0.35;

  const gunGroup = new THREE.Group();
  bodyPivot.add(leftLeg, rightLeg, spine, chassis, core, sensorHead, scannerVisor, leftArm, rightArm);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftArm,
    rightArm,
    gunGroup,
    setWeapon() {},
    recoil: 0
  };
}

function buildSiegeMechBoss(): SoldierRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  root.add(createContactShadow(1.65));

  const makeMechLeg = (x: number): { hip: THREE.Group; shinPivot: THREE.Group } => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 1.85, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.88, 0.52), MAT.droidMetal);
    thigh.position.y = -0.44;
    thigh.castShadow = true;

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.88, 0);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.84, 0.48), MAT.droidCrimson);
    shin.position.y = -0.37;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.92), MAT.droidMetal);
    foot.position.set(0, -0.85, -0.12);

    shinPivot.add(shin, foot);
    legPivot.add(thigh, shinPivot);
    return { hip: legPivot, shinPivot };
  };
  const leftLegRig = makeMechLeg(-0.56);
  const rightLegRig = makeMechLeg(0.56);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  const leftShin = leftLegRig.shinPivot;
  const rightShin = rightLegRig.shinPivot;

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.48, 0.55, 10), MAT.droidMetal);
  waist.position.set(0, 2.02, 0);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 1.15), MAT.droidCrimson);
  hull.position.set(0, 2.85, 0);
  hull.castShadow = true;

  const reactor = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 16), MAT.bossGoldCore);
  reactor.rotation.x = Math.PI / 2;
  reactor.position.set(0, 2.88, -0.56);

  for (const sx of [-1.05, 1.05]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.56, 0.72), MAT.droidMetal);
    pod.position.set(sx, 3.65, 0.05);
    pod.castShadow = true;
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.06), MAT.visorCrimson);
    frontPlate.position.set(sx, 3.65, -0.32);
    bodyPivot.add(pod, frontPlate);
  }

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.72), MAT.droidMetal);
  head.position.set(0, 3.74, -0.05);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.08), MAT.bossGoldCore);
  visor.position.set(0, 3.76, -0.4);

  const makeMechArm = (x: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(x, 3.15, 0);
    const armArmor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.75, 0.42), MAT.droidMetal);
    armArmor.position.y = -0.35;
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.15, 10), MAT.chrome);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, -0.75, -0.45);
    armPivot.add(armArmor, cannon);
    return armPivot;
  };
  const leftArm = makeMechArm(-1.12);
  const rightArm = makeMechArm(1.12);

  const gunGroup = new THREE.Group();
  bodyPivot.add(leftLeg, rightLeg, waist, hull, reactor, head, visor, leftArm, rightArm);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftArm,
    rightArm,
    gunGroup,
    setWeapon() {},
    recoil: 0
  };
}

export function createSoldierMesh(options: SoldierOptions): SoldierRig {
  if (options.team === 'player') return buildSciFiMarine(options.withGun ?? true);
  if (options.team === 'boss') return buildSiegeMechBoss();
  return buildCombatDroid();
}

export interface MotorcycleRig {
  group: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
}

let cachedMotoFairingGeo: THREE.ExtrudeGeometry | null = null;
function getMotoFairingGeo(): THREE.ExtrudeGeometry {
  if (cachedMotoFairingGeo) return cachedMotoFairingGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-0.62, 0.38);
  shape.lineTo(-0.68, 0.64);
  shape.lineTo(-0.36, 0.88);
  shape.lineTo(-0.08, 0.85);
  shape.lineTo(0.2, 0.66);
  shape.lineTo(0.66, 0.78);
  shape.lineTo(0.7, 0.62);
  shape.lineTo(0.34, 0.44);
  shape.lineTo(-0.34, 0.36);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  cachedMotoFairingGeo = geo;
  return geo;
}

export function createMotorcycleMesh(): MotorcycleRig {
  const group = new THREE.Group();

  const buildWheel = (z: number): THREE.Group => {
    const w = new THREE.Group();
    w.position.set(0, 0.36, z);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 12, 24), MAT.tire);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 16), MAT.chrome);
    disc.rotation.z = Math.PI / 2;
    const neonRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 20), MAT.visorCyan);
    neonRim.rotation.y = Math.PI / 2;
    w.add(tire, disc, neonRim);
    return w;
  };

  const frontWheel = buildWheel(-0.7);
  const rearWheel = buildWheel(0.66);

  const fairing = new THREE.Mesh(getMotoFairingGeo(), MAT.motoBody);
  fairing.position.set(0, 0.64, 0);
  fairing.castShadow = true;

  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.68), MAT.motoCobalt);
  cowl.position.set(0, 0.8, -0.18);
  cowl.rotation.x = 0.2;

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.06), MAT.windshield);
  windshield.position.set(0, 0.98, -0.44);
  windshield.rotation.x = -0.62;

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.68, 10), MAT.chrome);
  fork.position.set(0, 0.64, -0.52);
  fork.rotation.x = -0.38;

  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 8), MAT.chrome);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 0.96, -0.35);

  const thrusterGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.45, 10);
  for (const sx of [-0.22, 0.22]) {
    const ex = new THREE.Mesh(thrusterGeo, MAT.gunMetal);
    ex.rotation.x = Math.PI / 2 - 0.14;
    ex.position.set(sx, 0.46, 0.62);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), MAT.visorCyan);
    glow.rotation.x = Math.PI / 2 - 0.14;
    glow.position.set(sx, 0.43, 0.84);
    group.add(ex, glow);
  }

  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), MAT.visorCyan);
  headlight.position.set(0, 0.78, -0.66);

  group.add(frontWheel, rearWheel, fairing, cowl, windshield, fork, handleBar, headlight);
  return { group, frontWheel, rearWheel };
}

export function createRewardPreviewMesh(
  reward: BarrelReward,
  guns?: Record<WeaponKind, THREE.Group>
): THREE.Group {
  const group = new THREE.Group();
  if (reward.kind === 'weapon') {
    if (reward.weapon === 'moto') {
      const moto = createMotorcycleMesh().group;
      moto.scale.setScalar(0.95);
      moto.rotation.y = Math.PI / 2;
      group.add(moto);
      return group;
    }
    if (guns && guns[reward.weapon]) {
      const gun = guns[reward.weapon].clone();
      gun.scale.setScalar(1.85);
      gun.rotation.y += Math.PI / 4;
      group.add(gun);
      return group;
    }
    const weaponMesh = createSciFiWeaponMesh(reward.weapon);
    weaponMesh.scale.setScalar(1.65);
    weaponMesh.rotation.y = Math.PI / 4;
    group.add(weaponMesh);
  } else {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), MAT.marineArmor);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.8), MAT.visorCyan);
    group.add(crate, band);
  }
  return group;
}

function drawNumberBadge(canvas: HTMLCanvasElement, value: number): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const text = String(Math.max(0, Math.ceil(value)));
  ctx.font = '900 108px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 20;
  ctx.strokeStyle = '#111827';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2 + 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
}

let cachedBarrelGeo: THREE.LatheGeometry | null = null;
function getCurvedBarrelGeometry(): THREE.LatheGeometry {
  if (cachedBarrelGeo) return cachedBarrelGeo;
  const pts: THREE.Vector2[] = [];
  const halfLen = 1.02;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -halfLen + t * halfLen * 2;
    const bulge = Math.sin(t * Math.PI);
    const r = 0.74 + bulge * 0.14;
    pts.push(new THREE.Vector2(r, y));
  }
  cachedBarrelGeo = new THREE.LatheGeometry(pts, 24);
  return cachedBarrelGeo;
}

export interface BarrelVisual {
  group: THREE.Group;
  rollPivot: THREE.Group;
  preview: THREE.Group;
  setHp: (hp: number) => void;
  setBadgeOpacity: (alpha: number) => void;
  flash: () => void;
}

export function createBarrelMesh(
  hp: number,
  reward: BarrelReward,
  guns?: Record<WeaponKind, THREE.Group>,
  planetId: PlanetId = 'valkar'
): BarrelVisual {
  const group = new THREE.Group();
  group.add(createContactShadow(1.14));

  const rollPivot = new THREE.Group();
  rollPivot.position.y = 0.88;
  group.add(rollPivot);

  const drumTex = getBiomeBarrelTextures(planetId);
  const barrelMat = new THREE.MeshStandardMaterial({
    map: drumTex.map,
    bumpMap: drumTex.bumpMap,
    emissiveMap: drumTex.emissiveMap ?? null,
    emissive: new THREE.Color(
      planetId === 'pyros' ? 0xf97316 : planetId === 'nexo' ? 0xa855f7 : 0x000000
    ),
    emissiveIntensity: planetId === 'pyros' ? 0.78 : planetId === 'nexo' ? 0.82 : 0,
    bumpScale: 0.045,
    roughness: planetId === 'nexo' ? 0.34 : 0.48,
    metalness: planetId === 'kryos' ? 0.52 : 0.42
  });

  const bodyGeo =
    planetId === 'kryos'
      ? new THREE.CylinderGeometry(0.8, 0.8, 2.02, 22)
      : planetId === 'nexo'
        ? new THREE.CylinderGeometry(0.84, 0.84, 2.04, 8)
        : getCurvedBarrelGeometry();
  const bodyMesh = new THREE.Mesh(bodyGeo, barrelMat);
  bodyMesh.rotation.z = Math.PI / 2;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  rollPivot.add(bodyMesh);

  const capMat =
    planetId === 'kryos'
      ? new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.32, metalness: 0.45 })
      : planetId === 'pyros'
        ? new THREE.MeshStandardMaterial({ color: 0x1c1412, roughness: 0.55, metalness: 0.7 })
        : planetId === 'nexo'
          ? new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.3, metalness: 0.75 })
          : MAT.drumCap;
  const hoopMat =
    planetId === 'kryos'
      ? new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.25, metalness: 0.65 })
      : planetId === 'pyros'
        ? new THREE.MeshStandardMaterial({ color: 0x292220, roughness: 0.48, metalness: 0.72 })
        : planetId === 'nexo'
          ? new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.28, metalness: 0.8 })
          : MAT.hoopMetal;

  const segs = planetId === 'nexo' ? 8 : 22;
  const capGeo = new THREE.CylinderGeometry(
    planetId === 'nexo' ? 0.82 : 0.73,
    planetId === 'nexo' ? 0.82 : 0.73,
    0.06,
    segs
  );
  for (const x of [-0.99, 0.99]) {
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = x;
    rollPivot.add(cap);
  }

  const hoopPairs: Array<[number, number]> =
    planetId === 'kryos'
      ? [
          [-0.86, 0.82],
          [-0.36, 0.82],
          [0.36, 0.82],
          [0.86, 0.82]
        ]
      : planetId === 'nexo'
        ? [
            [-0.86, 0.86],
            [-0.36, 0.86],
            [0.36, 0.86],
            [0.86, 0.86]
          ]
        : [
            [-0.86, 0.79],
            [-0.36, 0.875],
            [0.36, 0.875],
            [0.86, 0.79]
          ];
  for (const [x, r] of hoopPairs) {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.095, segs), hoopMat);
    hoop.rotation.z = Math.PI / 2;
    hoop.position.x = x;
    rollPivot.add(hoop);
  }

  // Subtle glowing status strip around center rib
  const rimStripMat =
    planetId === 'pyros'
      ? new THREE.MeshBasicMaterial({ color: 0xf97316 })
      : planetId === 'nexo'
        ? new THREE.MeshBasicMaterial({ color: reward.kind === 'weapon' ? 0xe879f9 : 0x22d3ee })
        : reward.kind === 'weapon'
          ? MAT.amberGlow
          : MAT.visorCyan;
  const rimStrip = new THREE.Mesh(new THREE.TorusGeometry(0.875, 0.022, 8, 28), rimStripMat);
  rimStrip.rotation.y = Math.PI / 2;
  rollPivot.add(rimStrip);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  drawNumberBadge(canvas, hp);
  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const labelMat = new THREE.SpriteMaterial({
    map: labelTex,
    transparent: true,
    depthTest: false,
    opacity: 1
  });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 0.95, 0.98);
  labelSprite.scale.set(1.9, 1.08, 1);
  group.add(labelSprite);

  const preview = createRewardPreviewMesh(reward, guns);
  preview.position.set(0, 2.34, 0);
  group.add(preview);

  let lastRendered = Math.ceil(hp);

  return {
    group,
    rollPivot,
    preview,
    setHp(newHp: number) {
      const rounded = Math.max(0, Math.ceil(newHp));
      if (rounded === lastRendered) return;
      lastRendered = rounded;
      drawNumberBadge(canvas, rounded);
      labelTex.needsUpdate = true;
    },
    setBadgeOpacity(alpha: number) {
      labelMat.opacity = alpha;
    },
    flash() {
      barrelMat.emissive.setHex(0xe0f2fe);
      barrelMat.emissiveIntensity = 0.55;
      setTimeout(() => {
        barrelMat.emissiveIntensity = 0;
      }, 45);
    }
  };
}

export function formatGateLabel(op: GateOp, value: number): string {
  switch (op) {
    case 'add':
      return `+${value}`;
    case 'sub':
      return `-${value}`;
    case 'mul':
      return `×${value}`;
    case 'div':
      return `÷${value}`;
  }
}

export function isGatePositive(op: GateOp, value: number): boolean {
  if (op === 'mul' || op === 'add') return value >= 0;
  if (op === 'sub') return false;
  return value <= 1;
}

function drawGateCanvas(canvas: HTMLCanvasElement, text: string, positive: boolean): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  if (positive) {
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.66)');
    grad.addColorStop(0.5, 'rgba(37, 99, 235, 0.44)');
    grad.addColorStop(1, 'rgba(29, 78, 216, 0.68)');
  } else {
    grad.addColorStop(0, 'rgba(248, 113, 113, 0.66)');
    grad.addColorStop(0.5, 'rgba(220, 38, 38, 0.46)');
    grad.addColorStop(1, 'rgba(153, 27, 27, 0.68)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let y = 0; y < canvas.height; y += 16) {
    ctx.fillRect(0, y, canvas.width, 3);
  }

  ctx.strokeStyle = positive ? '#bae6fd' : '#fecaca';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  ctx.font = '900 118px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 18;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2 + 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
}

export interface GateVisual {
  group: THREE.Group;
  update: (op: GateOp, value: number) => void;
  tick: (dt: number) => void;
}

export function createGateMesh(op: GateOp, value: number): GateVisual {
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const positive = isGatePositive(op, value);
  drawGateCanvas(canvas, formatGateLabel(op, value), positive);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.RepeatWrapping;

  const panelMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.38), panelMat);
  panel.position.y = 1.28;
  group.add(panel);

  const barMat = new THREE.MeshBasicMaterial({
    color: positive ? 0x7dd3fc : 0xfca5a5
  });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.11, 0.14), barMat);
  topBar.position.y = 2.52;
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.14), barMat);
  botBar.position.y = 0.06;
  group.add(topBar, botBar);

  const postGeo = new THREE.CylinderGeometry(0.12, 0.14, 2.7, 12);
  for (const x of [-2.08, 2.08]) {
    const post = new THREE.Mesh(postGeo, MAT.chrome);
    post.position.set(x, 1.35, 0);
    post.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), barMat);
    cap.position.set(x, 2.72, 0);
    group.add(post, cap);
  }

  let prevKey = `${op}:${value}`;

  return {
    group,
    update(newOp: GateOp, newValue: number) {
      const key = `${newOp}:${newValue}`;
      if (key === prevKey) return;
      prevKey = key;
      const pos = isGatePositive(newOp, newValue);
      barMat.color.setHex(pos ? 0x7dd3fc : 0xfca5a5);
      drawGateCanvas(canvas, formatGateLabel(newOp, newValue), pos);
      tex.needsUpdate = true;
    },
    tick(dt: number) {
      tex.offset.y = (tex.offset.y - dt * 0.25) % 1;
    }
  };
}

export interface BastionVisual {
  group: THREE.Group;
  flash: () => void;
  update: (dt: number) => void;
  setBreachProgress?: (t: number) => void;
}

const BASTION_THEMES: Record<
  PlanetId,
  {
    hullCitadel: number;
    hullOutpost: number;
    armorCitadel: number;
    armorOutpost: number;
    trimColor: number;
    trimEmissive: number;
    coreColor: number;
    coreEmissive: number;
  }
> = {
  valkar: {
    hullCitadel: 0x1b1e2b,
    hullOutpost: 0x323946,
    armorCitadel: 0x7f1d1d,
    armorOutpost: 0x881b1b,
    trimColor: 0xfacc15,
    trimEmissive: 0x92400e,
    coreColor: 0xff2a2a,
    coreEmissive: 0xef4444
  },
  kryos: {
    hullCitadel: 0x13263a,
    hullOutpost: 0x263f58,
    armorCitadel: 0x0e4f73,
    armorOutpost: 0x155e75,
    trimColor: 0x7dd3fc,
    trimEmissive: 0x0284c7,
    coreColor: 0x38bdf8,
    coreEmissive: 0x0ea5e9
  },
  pyros: {
    hullCitadel: 0x191212,
    hullOutpost: 0x2d1f1d,
    armorCitadel: 0x5c140e,
    armorOutpost: 0x7c2d12,
    trimColor: 0xf97316,
    trimEmissive: 0xc2410c,
    coreColor: 0xff5500,
    coreEmissive: 0xea580c
  },
  nexo: {
    hullCitadel: 0x0f1026,
    hullOutpost: 0x1e1b4b,
    armorCitadel: 0x3b1764,
    armorOutpost: 0x4c1d95,
    trimColor: 0xe879f9,
    trimEmissive: 0x9333ea,
    coreColor: 0xd946ef,
    coreEmissive: 0xa855f7
  }
};

export function createBastionMesh(
  isCitadel: boolean,
  planetId: PlanetId = 'valkar'
): BastionVisual {
  const group = new THREE.Group();
  const theme = BASTION_THEMES[planetId];

  const hullMat = new THREE.MeshStandardMaterial({
    color: isCitadel ? theme.hullCitadel : theme.hullOutpost,
    roughness: 0.42,
    metalness: 0.65
  });
  const bunkerConcrete = new THREE.MeshStandardMaterial({
    color: planetId === 'kryos' ? 0x64748b : planetId === 'pyros' ? 0x3f3332 : 0x4b5563,
    roughness: 0.82,
    metalness: 0.18
  });
  const armorRed = new THREE.MeshStandardMaterial({
    color: isCitadel ? theme.armorCitadel : theme.armorOutpost,
    roughness: 0.36,
    metalness: 0.48
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: theme.trimColor,
    roughness: 0.25,
    metalness: 0.85,
    emissive: new THREE.Color(theme.trimEmissive),
    emissiveIntensity: 0.45
  });
  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: theme.coreColor,
    emissive: theme.coreEmissive,
    emissiveIntensity: 1.7,
    roughness: 0.15
  });

  // Grounded concrete plinth foundation & flanking curtain walls locking into compound blast-walls (x = +-6.45)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.48, 4.2), bunkerConcrete);
  plinth.position.set(0, 0.24, 0.1);
  plinth.receiveShadow = true;
  group.add(plinth);

  for (const sx of [-1, 1]) {
    const wingWall = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, isCitadel ? 3.8 : 2.9, 2.8),
      bunkerConcrete
    );
    wingWall.position.set(sx * 6.4, isCitadel ? 1.9 : 1.45, -0.1);
    wingWall.castShadow = true;
    wingWall.receiveShadow = true;

    const wingCap = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.32, 3.0), hullMat);
    wingCap.position.set(sx * 6.4, isCitadel ? 3.9 : 2.95, -0.1);

    // Sloped front concrete buttress anchoring wall into courtyard floor
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.1, isCitadel ? 2.6 : 1.9, 1.3), hullMat);
    buttress.position.set(sx * 5.2, isCitadel ? 1.3 : 0.95, 1.45);
    buttress.rotation.x = -0.22;
    buttress.castShadow = true;

    group.add(wingWall, wingCap, buttress);
  }

  if (!isCitadel) {
    // Normal City: grounded Brutalist Military Gatehouse & Guard Bunkers
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.7, 2.8), bunkerConcrete);
    baseWall.position.set(0, 1.35, -0.1);
    baseWall.castShadow = true;
    baseWall.receiveShadow = true;

    const upperParapet = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.48, 3.1), hullMat);
    upperParapet.position.set(0, 2.85, -0.1);

    // Gatehouse guard pillboxes on left & right flanks
    for (const sx of [-3.6, 3.6]) {
      const bunker = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.6, 3.1), armorRed);
      bunker.position.set(sx, 1.8, 0.1);
      bunker.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.42, 3.3), hullMat);
      cap.position.set(sx, 3.75, 0.1);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 0.2), coreGlowMat);
      slit.position.set(sx, 2.65, 1.66);

      // Twin mounted anti-squad turret barrels
      for (const ox of [-0.26, 0.26]) {
        const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.45, 8), MAT.chrome);
        cannon.rotation.x = Math.PI / 2;
        cannon.position.set(sx + ox, 2.05, 1.65);
        group.add(cannon);
      }

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), coreGlowMat);
      beacon.position.set(sx, 4.1, 0.65);
      group.add(bunker, cap, slit, beacon);
    }

    // Center recessed armored blast gate + military radar mast
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.55, 0.75), hullMat);
    gateFrame.position.set(0, 1.4, 1.2);
    const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.15, 0.45), MAT.droidMetal);
    gateDoor.position.set(0, 1.25, 1.45);
    const coreLight = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, 0.22), coreGlowMat);
    coreLight.position.set(0, 2.55, 1.6);

    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.0, 8), MAT.droidMetal);
    radarMast.position.set(0, 3.9, -0.2);
    const radarHead = new THREE.Group();
    radarHead.position.set(0, 4.85, -0.2);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.2, 0.35, 10), MAT.chrome);
    dish.position.set(0, 0, 0.25);
    dish.rotation.x = Math.PI / 3;
    radarHead.add(dish);

    group.add(baseWall, upperParapet, gateFrame, gateDoor, coreLight, radarMast, radarHead);

    return {
      group,
      flash() {
        armorRed.emissive.setHex(0xffffff);
        armorRed.emissiveIntensity = 0.55;
        setTimeout(() => {
          armorRed.emissiveIntensity = 0;
        }, 55);
      },
      update(dt: number) {
        radarHead.rotation.y += dt * 1.1;
      }
    };
  }

  // Main City (Ciudadela): Monumental Imperial City Gatehouse framed into perimeter walls
  // Split left/right piers leave a pass-through archway once the armored doors shatter open
  const pierLeft = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.7, 3.2), hullMat);
  pierLeft.position.set(-3.95, 1.85, -0.1);
  pierLeft.castShadow = true;
  pierLeft.receiveShadow = true;
  const pierRight = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.7, 3.2), hullMat);
  pierRight.position.set(3.95, 1.85, -0.1);
  pierRight.castShadow = true;
  pierRight.receiveShadow = true;

  const animatedRings: THREE.Mesh[] = [];
  const animatedSpires: THREE.Group[] = [];

  for (const sx of [-4.05, 4.05]) {
    // Tier 1 armored keep
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.0, 5.4, 3.4), armorRed);
    tower.position.set(sx, 2.7, 0.1);
    tower.castShadow = true;

    // Gold command trim band
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.34, 3.55), goldTrim);
    trim.position.set(sx, 4.0, 0.1);

    // Tier 2 upper command spire
    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.85, 2.2), hullMat);
    upper.position.set(sx, 6.1, 0.1);
    upper.castShadow = true;

    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.35, 4), goldTrim);
    crown.rotation.y = Math.PI / 4;
    crown.position.set(sx, 7.55, 0.1);

    // Dual stacked fortress cannons
    for (const cy of [2.4, 4.55]) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.9, 10), MAT.chrome);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(sx, cy, 1.85);
      group.add(cannon);
    }

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreGlowMat);
    const spireHead = new THREE.Group();
    spireHead.position.set(sx, 8.4, 0.1);
    spireHead.add(beacon);
    animatedSpires.push(spireHead);

    group.add(tower, trim, upper, crown, spireHead);
  }

  // Towering central imperial gatehouse arch + gold crest
  const bridgeArch = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.65, 2.6), hullMat);
  bridgeArch.position.set(0, 4.65, 0.05);
  bridgeArch.castShadow = true;

  const archGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.32, 2.75), goldTrim);
  archGoldTrim.position.set(0, 5.5, 0.05);

  const crestCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldTrim);
  crestCrown.position.set(0, 6.35, 0.55);

  const gateLeft = new THREE.Mesh(new THREE.BoxGeometry(2.18, 3.4, 0.55), MAT.droidMetal);
  gateLeft.position.set(-1.1, 1.7, 1.35);
  const gateRight = new THREE.Mesh(new THREE.BoxGeometry(2.18, 3.4, 0.55), MAT.droidMetal);
  gateRight.position.set(1.1, 1.7, 1.35);

  // Glowing Citadel Plasma Reactor Core + planet-specific fortress superstructures
  const coreMesh =
    planetId === 'kryos'
      ? new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), coreGlowMat)
      : new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14), coreGlowMat);
  coreMesh.position.set(0, 2.55, 1.65);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.09, 10, 32), goldTrim);
  outerRing.position.set(0, 2.55, 1.72);
  animatedRings.push(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.065, 8, 28), coreGlowMat);
  innerRing.position.set(0, 2.55, 1.8);
  animatedRings.push(innerRing);

  const archLight = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 0.3), coreGlowMat);
  archLight.position.set(0, 4.6, 1.42);

  if (planetId === 'kryos') {
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      flatShading: true
    });
    for (const sx of [-1, 1]) {
      const crystalA = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.6, 5), iceMat);
      crystalA.position.set(sx * 5.6, 4.9, 0.2);
      crystalA.rotation.z = sx * -0.22;
      const crystalB = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.4, 5), iceMat);
      crystalB.position.set(sx * 6.5, 1.8, 1.6);
      crystalB.rotation.z = sx * -0.18;
      group.add(crystalA, crystalB);
    }
  } else if (planetId === 'pyros') {
    const foundryMat = new THREE.MeshStandardMaterial({ color: 0x1a1211, roughness: 0.6, metalness: 0.65 });
    for (const sx of [-1, 1]) {
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 3.4, 8), foundryMat);
      chimney.position.set(sx * 5.6, 5.4, -0.4);
      const lavaCollar = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.14, 6, 16), coreGlowMat);
      lavaCollar.rotation.x = Math.PI / 2;
      lavaCollar.position.set(sx * 5.6, 6.7, -0.4);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 4), foundryMat);
      spike.position.set(sx * 4.9, 1.2, 2.0);
      spike.rotation.x = 0.45;
      group.add(chimney, lavaCollar, spike);
    }
  } else if (planetId === 'nexo') {
    const haloArch = new THREE.Mesh(
      new THREE.TorusGeometry(3.9, 0.14, 10, 36, Math.PI),
      coreGlowMat
    );
    haloArch.position.set(0, 4.9, 0.3);
    group.add(haloArch);
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.38, 1.6), hullMat);
      wing.position.set(sx * 6.1, 6.2, 0.1);
      wing.rotation.z = sx * 0.32;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.3), coreGlowMat);
      blade.position.set(sx * 2.35, 3.3, 1.65);
      group.add(wing, blade);
    }
  }

  group.add(
    pierLeft,
    pierRight,
    bridgeArch,
    archGoldTrim,
    crestCrown,
    gateLeft,
    gateRight,
    coreMesh,
    outerRing,
    innerRing,
    archLight
  );

  return {
    group,
    flash() {
      armorRed.emissive.setHex(0xffffff);
      armorRed.emissiveIntensity = 0.65;
      setTimeout(() => {
        armorRed.emissiveIntensity = 0;
      }, 65);
    },
    update(dt: number) {
      if (animatedRings[0]) {
        animatedRings[0].rotation.z += dt * 1.4;
      }
      if (animatedRings[1]) {
        animatedRings[1].rotation.z -= dt * 2.2;
      }
      for (const s of animatedSpires) {
        s.rotation.y += dt * 1.8;
      }
    },
    setBreachProgress(t: number) {
      const clamped = Math.max(0, Math.min(1, t));
      const coreFade = Math.max(0, 1 - clamped / 0.3);
      coreMesh.visible = coreFade > 0.02;
      outerRing.visible = coreFade > 0.02;
      innerRing.visible = coreFade > 0.02;
      coreMesh.scale.setScalar(Math.max(0.01, coreFade));
      outerRing.scale.setScalar(Math.max(0.01, 1 + (1 - coreFade) * 0.6));
      innerRing.scale.setScalar(Math.max(0.01, coreFade));

      const p = Math.min(1, clamped / 0.72);
      const e = 1 - Math.pow(1 - p, 2);
      gateLeft.position.set(-1.1 - e * 1.85, 1.7 - e * 0.45, 1.35 - e * 1.65);
      gateLeft.rotation.set(e * 0.25, e * 1.15, e * 0.18);
      gateRight.position.set(1.1 + e * 1.85, 1.7 - e * 0.45, 1.35 - e * 1.65);
      gateRight.rotation.set(e * 0.25, -e * 1.15, -e * 0.18);
    }
  };
}

export function createOutpostBarricadeMesh(): THREE.Group {
  const group = new THREE.Group();
  const postMat = MAT.marineArmor;
  const barrierMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  // Grounded Vanguard assault trench curb
  const curb = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.28, 0.72), MAT.concrete);
  curb.position.set(0, 0.14, 0);
  curb.receiveShadow = true;
  group.add(curb);

  const shieldWall = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 0.9), barrierMat);
  shieldWall.position.set(0, 0.58, 0);
  group.add(shieldWall);

  for (const x of [-4.4, -1.6, 1.6, 4.4]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.48), postMat);
    pylon.position.set(x, 0.52, 0);
    pylon.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), MAT.visorCyan);
    cap.position.set(x, 1.12, 0);
    group.add(pylon, cap);
  }

  // Angled steel flank shields & supply crates tying Vanguard line to courtyard perimeter
  for (const sx of [-1, 1]) {
    const blastShield = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 0.55), MAT.hoopMetal);
    blastShield.position.set(sx * 4.9, 0.58, 0.2);
    blastShield.rotation.y = sx * -0.28;
    blastShield.castShadow = true;

    const ammoCrate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.75), MAT.marineAccent);
    ammoCrate.position.set(sx * 4.4, 0.28, 0.85);
    group.add(blastShield, ammoCrate);
  }

  return group;
}

export interface DefenseFortressVisual {
  group: THREE.Group;
  flash: () => void;
  update: (dt: number) => void;
}

export function createDefenseFortressMesh(planetId: PlanetId = 'valkar'): DefenseFortressVisual {
  const group = new THREE.Group();
  let flashTime = 0;
  let clock = 0;

  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const apronMat =
    planetId === 'pyros'
      ? new THREE.MeshStandardMaterial({ color: 0x3a2f2d, roughness: 0.82, metalness: 0.25 })
      : planetId === 'kryos'
        ? new THREE.MeshStandardMaterial({ color: 0x9fc4df, roughness: 0.76 })
        : planetId === 'nexo'
          ? new THREE.MeshStandardMaterial({ color: 0x1e2547, roughness: 0.45, metalness: 0.55 })
          : MAT.concrete;

  // Reinforced concrete foundation apron spanning the full bridge width
  const apron = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.26, 2.1), apronMat);
  apron.position.set(0, 0.13, 0);
  apron.receiveShadow = true;
  group.add(apron);

  // Left & Right armored fortress walls with low front battlements (camera behind looks cleanly over)
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.38, 1.35), MAT.marineArmor);
    wall.position.set(sx * 3.15, 0.69, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.16, 1.42), MAT.visorCyan);
    trim.position.set(sx * 3.15, 1.34, 0);
    group.add(trim);

    // Parapet merlons
    for (const mx of [-1.05, 0, 1.05]) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.36), apronMat);
      merlon.position.set(sx * 3.15 + mx, 1.56, -0.45);
      merlon.castShadow = true;
      group.add(merlon);
    }

    // Parapet defense turret housing facing -Z up the highway
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.32, 12), MAT.hoopMetal);
    turretBase.position.set(sx * 2.8, 1.54, -0.1);
    const turretHead = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.62), MAT.marineArmor);
    turretHead.position.set(sx * 2.8, 1.78, -0.14);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 8), MAT.chrome);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(sx * 2.8 - 0.14, 1.78, -0.58);
    const barrelR = barrelL.clone();
    barrelR.position.x = sx * 2.8 + 0.14;
    group.add(turretBase, turretHead, barrelL, barrelR);

    // Corner armored watchtower + glowing cyan beacon
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.75, 1.65), MAT.droidMetal);
    tower.position.set(sx * 4.75, 1.38, 0.08);
    tower.castShadow = true;
    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.28, 1.82), MAT.marineArmor);
    towerCap.position.set(sx * 4.75, 2.85, 0.08);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), beaconMat);
    beacon.position.set(sx * 4.75, 3.22, 0.08);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.75, 6), MAT.chrome);
    antenna.position.set(sx * 4.75, 3.15, 0.08);
    group.add(tower, towerCap, antenna, beacon);
  }

  // Central Sally Gate pillars & overhead lintel (units march out onto the highway)
  for (const gx of [-1.52, 1.52]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.15, 1.5), MAT.marineArmor);
    pillar.position.set(gx, 1.08, 0);
    pillar.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.45), MAT.visorCyan);
    cap.position.set(gx, 2.24, -0.35);
    group.add(pillar, cap);
  }
  const gateArch = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.44, 1.35), MAT.marineArmor);
  gateArch.position.set(0, 2.1, 0);
  gateArch.castShadow = true;
  const gateEnergy = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 1.82), shieldMat);
  gateEnergy.position.set(0, 0.96, -0.58);
  group.add(gateArch, gateEnergy);

  return {
    group,
    flash() {
      flashTime = 0.16;
    },
    update(dt: number) {
      clock += dt * 4.5;
      if (flashTime > 0) {
        flashTime = Math.max(0, flashTime - dt);
        shieldMat.color.setHex(0xf97316);
        shieldMat.opacity = 0.72;
        beaconMat.color.setHex(0xfacc15);
      } else {
        shieldMat.color.setHex(0x38bdf8);
        shieldMat.opacity = 0.3 + Math.sin(clock) * 0.08;
        beaconMat.color.setHex(0x38bdf8);
      }
    }
  };
}

export interface TrapVisual {
  group: THREE.Group;
  update: (dt: number) => void;
  setActive?: (active: boolean) => void;
  setPhase?: (angle: number) => void;
}

export function createTrapMesh(kind: TrapKind, width = 3.2): TrapVisual {
  const group = new THREE.Group();
  let clock = Math.random() * 6;

  if (kind === 'laserBar') {
    const emitterGeo = new THREE.BoxGeometry(0.45, 0.95, 0.45);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(emitterGeo, MAT.droidMetal);
      post.position.set(sx * (width * 0.5), 0.48, 0);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), MAT.visorCrimson);
      cap.position.set(sx * (width * 0.5), 0.96, 0);
      group.add(post, cap);
    }

    const hazardStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.42),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.22,
        depthWrite: false
      })
    );
    hazardStrip.rotation.x = -Math.PI / 2;
    hazardStrip.position.y = 0.03;
    group.add(hazardStrip);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff2a2a,
      transparent: true,
      opacity: 0.9
    });
    const beam1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, width, 10), beamMat);
    beam1.rotation.z = Math.PI / 2;
    beam1.position.y = 0.78;
    const beam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, width, 8), beamMat);
    beam2.rotation.z = Math.PI / 2;
    beam2.position.y = 0.36;
    group.add(beam1, beam2);

    return {
      group,
      update(dt: number) {
        clock += dt * 10;
        beamMat.opacity = 0.68 + Math.sin(clock) * 0.26;
      }
    };
  }

  if (kind === 'sawBlade') {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width + 1.4, 0.16, 0.46), MAT.hoopMetal);
    rail.position.y = 0.08;
    group.add(rail);

    const bladePivot = new THREE.Group();
    bladePivot.position.y = 0.65;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.14, 18), MAT.chrome);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), MAT.visorCrimson);
    hub.rotation.x = Math.PI / 2;
    bladePivot.add(disc, hub);

    const toothGeo = new THREE.ConeGeometry(0.14, 0.36, 4);
    for (let t = 0; t < 8; t++) {
      const ang = (t / 8) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, MAT.visorCrimson);
      tooth.position.set(Math.cos(ang) * 0.92, Math.sin(ang) * 0.92, 0);
      tooth.rotation.z = ang - Math.PI / 2;
      bladePivot.add(tooth);
    }
    group.add(bladePivot);

    return {
      group,
      update(dt: number) {
        bladePivot.rotation.z -= dt * 11.5;
      }
    };
  }

  if (kind === 'cryoField') {
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.86,
      flatShading: true
    });
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.48, width * 0.52, 0.07, 16),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      })
    );
    pad.position.y = 0.04;
    group.add(pad);

    const frostRing = new THREE.Mesh(
      new THREE.RingGeometry(width * 0.38, width * 0.5, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    frostRing.rotation.x = -Math.PI / 2;
    frostRing.position.y = 0.06;
    group.add(frostRing);

    const spikeOffsets: Array<[number, number, number, number]> = [
      [0, 0, 1.15, 0.34],
      [-0.65, -0.35, 0.88, 0.28],
      [0.62, -0.3, 0.92, 0.28],
      [-0.42, 0.48, 0.78, 0.24],
      [0.48, 0.42, 0.84, 0.25]
    ];
    const spread = width / 2.6;
    const spikesGroup = new THREE.Group();
    for (const [ox, oz, sh, sr] of spikeOffsets) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(sr * Math.min(1.15, spread), sh, 5), iceMat);
      spike.position.set(ox * spread, sh * 0.45, oz * spread);
      spike.rotation.z = ox * -0.18;
      spike.rotation.x = oz * 0.15;
      spike.castShadow = true;
      spikesGroup.add(spike);
    }
    group.add(spikesGroup);

    return {
      group,
      update(dt: number) {
        clock += dt * 2.8;
        frostRing.rotation.z += dt * 1.1;
        iceMat.emissiveIntensity = 0.52 + Math.sin(clock) * 0.22;
      }
    };
  }

  if (kind === 'lavaVent') {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.44, width * 0.54, 0.24, 8),
      MAT.droidMetal
    );
    collar.position.y = 0.12;
    collar.castShadow = true;
    group.add(collar);

    const poolMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(width * 0.36, 16), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.25;
    group.add(pool);

    const plumeGroup = new THREE.Group();
    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    const innerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    const outerCone = new THREE.Mesh(
      new THREE.ConeGeometry(width * 0.34, 2.3, 12, 1, true),
      outerFlameMat
    );
    outerCone.position.y = 1.2;
    const innerCone = new THREE.Mesh(
      new THREE.ConeGeometry(width * 0.18, 1.8, 10),
      innerFlameMat
    );
    innerCone.position.y = 0.95;
    const heatRing = new THREE.Mesh(
      new THREE.TorusGeometry(width * 0.38, 0.08, 6, 18),
      outerFlameMat
    );
    heatRing.rotation.x = Math.PI / 2;
    heatRing.position.y = 0.32;
    plumeGroup.add(outerCone, innerCone, heatRing);
    group.add(plumeGroup);

    let isErupting = true;
    return {
      group,
      setActive(active: boolean) {
        isErupting = active;
      },
      update(dt: number) {
        clock += dt * 12;
        if (isErupting) {
          plumeGroup.visible = true;
          const pulse = 0.92 + Math.sin(clock) * 0.12;
          plumeGroup.scale.set(1, pulse, 1);
          plumeGroup.rotation.y += dt * 4.2;
          poolMat.color.setHex(0xfde047);
        } else {
          plumeGroup.visible = false;
          poolMat.color.setHex(Math.sin(clock * 0.5) > 0 ? 0xc2410c : 0x7c2d12);
        }
      }
    };
  }

  if (kind === 'plasmaArc') {
    const emitterMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.35,
      metalness: 0.75
    });
    const capMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.42), emitterMat);
      post.position.set(sx * (width * 0.5), 0.52, 0);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), capMat);
      cap.position.set(sx * (width * 0.5), 1.15, 0);
      group.add(post, cap);
    }

    const hazardStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.44),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.24,
        depthWrite: false
      })
    );
    hazardStrip.rotation.x = -Math.PI / 2;
    hazardStrip.position.y = 0.03;
    group.add(hazardStrip);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.92
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9
    });
    const beam1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, width, 10), beamMat);
    beam1.rotation.z = Math.PI / 2;
    beam1.position.y = 0.85;
    const beam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, width, 8), coreMat);
    beam2.rotation.z = Math.PI / 2;
    beam2.position.y = 0.44;
    group.add(beam1, beam2);

    return {
      group,
      update(dt: number) {
        clock += dt * 11;
        beamMat.opacity = 0.72 + Math.sin(clock) * 0.24;
        coreMat.opacity = 0.7 + Math.cos(clock * 1.3) * 0.25;
      }
    };
  }

  if (kind === 'lavaPit') {
    const rx = width * 0.48;
    const rz = 1.04;
    // Asymmetric jagged fracture profile (not a rectangle!)
    const radialProfile = [
      1.06, 0.78, 1.12, 0.88, 1.15, 0.74, 1.05, 1.14, 0.79, 1.08, 0.84, 1.16, 0.81, 1.02
    ];
    const pts: Array<[number, number]> = radialProfile.map((mult, idx) => {
      const ang = (idx / radialProfile.length) * Math.PI * 2 + 0.18;
      return [Math.cos(ang) * rx * mult, Math.sin(ang) * rz * mult];
    });

    const makeJaggedShape = (scaleFactor: number) => {
      const shape = new THREE.Shape();
      pts.forEach(([px, pz], idx) => {
        const sx = px * scaleFactor;
        const sy = -pz * scaleFactor; // rotation.x = -PI/2 maps shape +Y -> world -Z
        if (idx === 0) shape.moveTo(sx, sy);
        else shape.lineTo(sx, sy);
      });
      shape.closePath();
      return shape;
    };

    // 1. Spiderweb road crack & scorch decal radiating across intact tarmac
    const crackDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 1.46, 3.05),
      new THREE.MeshBasicMaterial({
        map: getRoadCrackTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    crackDecal.rotation.x = -Math.PI / 2;
    crackDecal.position.y = 0.016;
    group.add(crackDecal);

    // 2. Jagged deep sunken crater rim shadow & glowing molten undercut
    const outerRimMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(makeJaggedShape(1.04)),
      new THREE.MeshBasicMaterial({ color: 0x0b0909 })
    );
    outerRimMesh.rotation.x = -Math.PI / 2;
    outerRimMesh.position.y = 0.021;
    group.add(outerRimMesh);

    const undercutMat = new THREE.MeshBasicMaterial({ color: 0xea580c });
    const undercutMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(makeJaggedShape(0.95)),
      undercutMat
    );
    undercutMesh.rotation.x = -Math.PI / 2;
    undercutMesh.position.y = 0.026;
    group.add(undercutMesh);

    // 3. Irregular jagged molten lava surface with clean normalized UVs
    const lavaTex = getLavaPitTexture().clone();
    lavaTex.needsUpdate = true;
    const lavaGeo = new THREE.ShapeGeometry(makeJaggedShape(0.88));
    const posAttr = lavaGeo.attributes.position;
    const uvAttr = lavaGeo.attributes.uv;
    for (let v = 0; v < posAttr.count; v++) {
      uvAttr.setXY(v, posAttr.getX(v) / (width * 1.05) + 0.5, posAttr.getY(v) / 2.3 + 0.5);
    }
    uvAttr.needsUpdate = true;
    const lavaPool = new THREE.Mesh(lavaGeo, new THREE.MeshBasicMaterial({ map: lavaTex }));
    lavaPool.rotation.x = -Math.PI / 2;
    lavaPool.position.y = 0.032;
    group.add(lavaPool);

    // 4. Tilted broken asphalt slabs, rubble & exposed steel rebar along the jagged perimeter
    const asphaltSlabMat = new THREE.MeshStandardMaterial({
      color: 0x3f454f,
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true
    });
    const fracturedEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x1e2026,
      roughness: 0.94,
      flatShading: true
    });
    const rebarMat = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      roughness: 0.45,
      metalness: 0.72,
      emissive: 0x9a3412,
      emissiveIntensity: 0.35
    });

    const chunkGeo = new THREE.DodecahedronGeometry(0.24, 0);
    pts.forEach(([px, pz], idx) => {
      const len = Math.hypot(px, pz) || 1;
      const nx = px / len;
      const nz = pz / len;

      // Tilted broken tarmac chunk collapsing into the crater
      const slab = new THREE.Mesh(chunkGeo, idx % 2 === 0 ? asphaltSlabMat : fracturedEdgeMat);
      slab.scale.set(1.15 + (idx % 3) * 0.32, 0.32 + (idx % 2) * 0.14, 0.95 + ((idx + 1) % 2) * 0.3);
      slab.position.set(px * 0.98, 0.045 + (idx % 2) * 0.025, pz * 0.98);
      slab.rotation.y = Math.atan2(px, pz) + (idx % 3) * 0.3;
      slab.rotation.x = nz * -0.26;
      slab.rotation.z = nx * 0.26;
      slab.castShadow = true;
      group.add(slab);

      // Scattered small asphalt rubble slightly outside the fracture
      if (idx % 2 === 1) {
        const pebble = new THREE.Mesh(chunkGeo, asphaltSlabMat);
        pebble.scale.set(0.45, 0.22, 0.4);
        pebble.position.set(px * 1.15, 0.028, pz * 1.15);
        pebble.rotation.y = idx * 1.1;
        group.add(pebble);
      }

      // Exposed bent rebar jutting inward over the molten pit
      if (idx % 3 === 0) {
        const rebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.48, 6), rebarMat);
        rebar.position.set(px * 0.86, 0.06, pz * 0.86);
        rebar.rotation.y = Math.atan2(-px, -pz);
        rebar.rotation.x = Math.PI / 2 + 0.18;
        group.add(rebar);
      }
    });

    // 5. Animated rising molten bubbles inside the irregular pit
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const bubbles: Array<{ mesh: THREE.Mesh; offset: number }> = [];
    const bubbleCoords: Array<[number, number]> = [
      [-width * 0.18, -0.18],
      [width * 0.15, 0.22],
      [-0.05, 0.06]
    ];
    bubbleCoords.forEach(([bx, bz], b) => {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), bubbleMat);
      bubble.position.set(bx, 0.05, bz);
      group.add(bubble);
      bubbles.push({ mesh: bubble, offset: b * 2.1 });
    });

    return {
      group,
      update(dt: number) {
        clock += dt * 4.5;
        lavaTex.offset.x += dt * 0.05;
        lavaTex.offset.y -= dt * 0.09;
        undercutMat.color.setHex(Math.sin(clock * 0.8) > 0 ? 0xf97316 : 0xea580c);
        for (const b of bubbles) {
          const cycle = (Math.sin(clock + b.offset) + 1) * 0.5;
          b.mesh.scale.setScalar(0.5 + cycle * 0.72);
          b.mesh.position.y = 0.03 + cycle * 0.1;
        }
      }
    };
  }

  if (kind === 'spinningLaser') {
    const turretMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.32,
      metalness: 0.78
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 0.3, 8), turretMat);
    base.position.y = 0.15;
    base.castShadow = true;
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.3;
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.85, 8), turretMat);
    pylon.position.y = 0.6;
    const cap = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 })
    );
    cap.position.y = 1.18;

    const radius = width * 0.5;
    const sweepRing = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.12, radius, 32),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    sweepRing.rotation.x = -Math.PI / 2;
    sweepRing.position.y = 0.025;
    group.add(base, collar, pylon, cap, sweepRing);

    const rotor = new THREE.Group();
    rotor.position.y = 0.68;
    const outerBeamMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.9
    });
    const coreBeamMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.95
    });
    const beamOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, width, 10),
      outerBeamMat
    );
    beamOuter.rotation.z = Math.PI / 2;
    const beamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, width, 8),
      coreBeamMat
    );
    beamCore.rotation.z = Math.PI / 2;
    rotor.add(beamOuter, beamCore);

    for (const sx of [-1, 1]) {
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      );
      tip.position.x = sx * radius;
      rotor.add(tip);
    }
    group.add(rotor);

    return {
      group,
      setPhase(angle: number) {
        rotor.rotation.y = angle;
      },
      update(dt: number) {
        clock += dt * 10;
        outerBeamMat.opacity = 0.72 + Math.sin(clock) * 0.22;
        cap.rotation.y += dt * 2.6;
      }
    };
  }

  if (kind === 'swingingAxe') {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334e68,
      roughness: 0.38,
      metalness: 0.72
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.88
    });
    const cryoEdgeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const pivotY = 4.35;
    const postHalfX = Math.min(4.75, Math.max(3.35, width * 0.58));

    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, pivotY + 0.1, 0.34), steelMat);
      pillar.position.set(sx * postHalfX, (pivotY + 0.1) * 0.5, 0);
      pillar.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.4), cryoEdgeMat);
      cap.position.set(sx * postHalfX, pivotY + 0.12, 0);
      group.add(pillar, cap);
    }

    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(postHalfX * 2 + 0.4, 0.24, 0.28), steelMat);
    crossbar.position.set(0, pivotY, 0);
    group.add(crossbar);

    const dangerStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.92, 0.46),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false
      })
    );
    dangerStrip.rotation.x = -Math.PI / 2;
    dangerStrip.position.y = 0.025;
    group.add(dangerStrip);

    const pendulumPivot = new THREE.Group();
    pendulumPivot.position.set(0, pivotY, 0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 12), steelMat);
    hub.rotation.x = Math.PI / 2;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.55, 8), MAT.chrome);
    shaft.position.y = -1.78;
    pendulumPivot.add(hub, shaft);

    // Sculpted double-edged glacial battle axe head at y = -3.55 (bottom arc ~0.8m off ground)
    const axeHead = new THREE.Group();
    axeHead.position.y = -3.55;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.26), steelMat);
    axeHead.add(collar);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.18, 0.2);
    bladeShape.quadraticCurveTo(0.95, 0.65, 1.05, 0);
    bladeShape.quadraticCurveTo(0.95, -0.65, 0.18, -0.2);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1
    });
    bladeGeo.translate(0, 0, -0.04);

    for (const sx of [-1, 1]) {
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.scale.x = sx;
      blade.castShadow = true;
      const edgeTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.04, 6, 14, Math.PI * 0.72),
        cryoEdgeMat
      );
      edgeTrim.position.set(sx * 0.45, 0, 0);
      edgeTrim.rotation.z = sx > 0 ? -Math.PI * 0.36 : Math.PI * 0.64;
      axeHead.add(blade, edgeTrim);
    }

    pendulumPivot.add(axeHead);
    group.add(pendulumPivot);

    return {
      group,
      setPhase(angle: number) {
        pendulumPivot.rotation.z = angle;
      },
      update() {
        // Driven smoothly via engine setPhase
      }
    };
  }

  // 'mineCluster'
  const blinkMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(width * 0.48, width * 0.52, 0.08, 16),
    MAT.droidMetal
  );
  pad.position.y = 0.04;
  group.add(pad);

  const offsets = [
    [-0.55, -0.25],
    [0.52, -0.22],
    [0, 0.38]
  ];
  for (const [ox, oz] of offsets) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.24, 12), MAT.gunMetal);
    body.position.set(ox, 0.16, oz);
    body.castShadow = true;
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), blinkMat);
    light.position.set(ox, 0.3, oz);
    group.add(body, light);
  }

  return {
    group,
    update(dt: number) {
      clock += dt * 7;
      blinkMat.color.setHex(Math.sin(clock) > 0 ? 0xff2a2a : 0x7f1d1d);
    }
  };
}

export interface BreachPortalVisual {
  group: THREE.Group;
  update: (dt: number) => void;
}

export function createBreachPortalMesh(): BreachPortalVisual {
  const group = new THREE.Group();
  const frameMat = MAT.droidMetal;
  const ringMat = MAT.visorCrimson;

  const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.5, 2.4), MAT.concrete);
  base.position.set(0, 0.25, 0);
  group.add(base);

  for (const sx of [-3.6, 3.6]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.6, 1.8), frameMat);
    pylon.position.set(sx, 2.3, 0);
    pylon.castShadow = true;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), ringMat);
    beacon.position.set(sx, 4.8, 0);
    group.add(pylon, beacon);
  }

  const arch = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.9, 1.6), frameMat);
  arch.position.set(0, 4.4, 0);
  group.add(arch);

  const portalRingOuter = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 10, 32), ringMat);
  portalRingOuter.position.set(0, 2.25, 0.2);
  const portalRingInner = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.09, 8, 28),
    MAT.bossGoldCore
  );
  portalRingInner.position.set(0, 2.25, 0.32);
  const portalGlow = new THREE.Mesh(
    new THREE.CircleGeometry(1.68, 24),
    new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    })
  );
  portalGlow.position.set(0, 2.25, 0.12);
  group.add(portalRingOuter, portalRingInner, portalGlow);

  return {
    group,
    update(dt: number) {
      portalRingOuter.rotation.z += dt * 1.4;
      portalRingInner.rotation.z -= dt * 2.1;
    }
  };
}
