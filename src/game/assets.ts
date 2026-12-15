import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PlanetId } from './campaign';
import type { WeaponKind } from './types';

export interface CharacterTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  normScale: number;
}

export interface LoadedAssets {
  marine: CharacterTemplate;
  droid: CharacterTemplate;
  boss: CharacterTemplate;
  guns: Record<WeaponKind, THREE.Group>;
}

const loader = new GLTFLoader();

function loadGlb(path: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    loader.load(path, resolve, undefined, reject);
  });
}

const PLANET_ENEMY_PALETTES: Record<
  PlanetId,
  {
    main: number;
    eye: number;
    eyeEmissive: number;
    lightgreen: number;
    orange: number;
    bossMain2: number;
    bossGrey: number;
    bossDark: number;
    bossEdge: number;
    bossEdgeEmissive: number;
  }
> = {
  valkar: {
    main: 0xb91c1c,
    eye: 0xff2a2a,
    eyeEmissive: 0xef4444,
    lightgreen: 0xfacc15,
    orange: 0x991b1b,
    bossMain2: 0x27272a,
    bossGrey: 0x3f3f46,
    bossDark: 0x18181b,
    bossEdge: 0xdc2626,
    bossEdgeEmissive: 0x991b1b
  },
  kryos: {
    main: 0xe0f2fe,
    eye: 0x00f5ff,
    eyeEmissive: 0x0284c7,
    lightgreen: 0x7dd3fc,
    orange: 0x0284c7,
    bossMain2: 0x16324f,
    bossGrey: 0xbae6fd,
    bossDark: 0x0c243a,
    bossEdge: 0x38bdf8,
    bossEdgeEmissive: 0x0369a1
  },
  pyros: {
    main: 0x291c1a,
    eye: 0xff5500,
    eyeEmissive: 0xf97316,
    lightgreen: 0xfde047,
    orange: 0xea580c,
    bossMain2: 0x1c1412,
    bossGrey: 0x452f2a,
    bossDark: 0x120b0a,
    bossEdge: 0xf97316,
    bossEdgeEmissive: 0xc2410c
  },
  nexo: {
    main: 0x1e1b4b,
    eye: 0xf0abfc,
    eyeEmissive: 0xd946ef,
    lightgreen: 0x22d3ee,
    orange: 0x7c3aed,
    bossMain2: 0x0f172a,
    bossGrey: 0x312e81,
    bossDark: 0x090b18,
    bossEdge: 0xe879f9,
    bossEdgeEmissive: 0x9333ea
  }
};

function styleMaterials(
  root: THREE.Object3D,
  team: 'player' | 'enemy' | 'boss' | 'gun',
  accentColor = 0x38bdf8,
  planetId: PlanetId = 'valkar'
): void {
  const pal = PLANET_ENEMY_PALETTES[planetId];
  root.traverse((obj) => {
    if (obj.name === 'Sword') {
      obj.visible = false;
    }
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const cloned = materials.map((m) => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      const name = (mat.name || '').toLowerCase();

      if (team === 'player') {
        if (name === 'main') {
          mat.color.setHex(0x2563eb);
          mat.roughness = 0.42;
          mat.metalness = 0.25;
        } else if (name === 'accent' || name === 'blade_edge') {
          mat.color.setHex(0x38bdf8);
          mat.emissive.setHex(0x0ea5e9);
          mat.emissiveIntensity = 1.25;
        } else if (name === 'accent_dark') {
          mat.color.setHex(0x1e3a8a);
        }
      } else if (team === 'enemy' || team === 'boss') {
        if (name === 'main') {
          mat.color.setHex(pal.main);
          mat.roughness = 0.36;
          mat.metalness = 0.38;
        } else if (name === 'eye') {
          mat.color.setHex(pal.eye);
          mat.emissive.setHex(pal.eyeEmissive);
          mat.emissiveIntensity = 1.8;
        } else if (name === 'lightgreen') {
          mat.color.setHex(pal.lightgreen);
          mat.emissive.setHex(pal.eyeEmissive);
          mat.emissiveIntensity = 1.5;
        } else if (name === 'orange') {
          mat.color.setHex(pal.orange);
        } else if (team === 'boss') {
          if (name === 'main2') {
            mat.color.setHex(pal.bossMain2);
            mat.roughness = 0.36;
            mat.metalness = 0.52;
          } else if (name === 'grey' || name === 'lightgrey') {
            mat.color.setHex(pal.bossGrey);
            mat.roughness = 0.35;
            mat.metalness = 0.55;
          } else if (name === 'dark') {
            mat.color.setHex(pal.bossDark);
            mat.roughness = 0.42;
            mat.metalness = 0.45;
          } else if (name === 'edge') {
            mat.color.setHex(pal.bossEdge);
            mat.emissive.setHex(pal.bossEdgeEmissive);
            mat.emissiveIntensity = 0.65;
          }
        }
      } else if (team === 'gun') {
        if (name === 'main') {
          mat.color.setHex(accentColor);
          mat.emissive.setHex(accentColor);
          mat.emissiveIntensity = 0.35;
        }
        mat.roughness = 0.35;
        mat.metalness = 0.65;
      }
      return mat;
    });

    obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
  });
}

function measureModelHeight(scene: THREE.Object3D): number {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const h = box.max.y - box.min.y;
  return Number.isFinite(h) && h > 0.05 ? h : 1.8;
}

function normalizeGun(gltf: GLTF, accentColor: number): THREE.Group {
  const wrap = new THREE.Group();
  const model = gltf.scene;
  styleMaterials(model, 'gun', accentColor);
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  const scale = 0.65 / maxDim;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  // Quaternius guns typically point along +X or +Z; orient cleanly along -Z
  if (size.x >= size.z) {
    wrap.rotation.y = Math.PI / 2;
  } else {
    wrap.rotation.y = Math.PI;
  }
  wrap.add(model);
  return wrap;
}

let cachedAssetsPromise: Promise<LoadedAssets> | null = null;

export function loadGameAssets(): Promise<LoadedAssets> {
  if (cachedAssetsPromise) return cachedAssetsPromise;

  cachedAssetsPromise = Promise.all([
    loadGlb('./models/marine_cyber.glb'),
    loadGlb('./models/droid.glb'),
    loadGlb('./models/boss.glb'),
    loadGlb('./models/gun_rifle.glb'),
    loadGlb('./models/gun_twin.glb'),
    loadGlb('./models/gun_shotgun.glb'),
    loadGlb('./models/gun_minigun.glb'),
    loadGlb('./models/gun_laser.glb')
  ]).then(([marineGltf, droidGltf, bossGltf, rifleG, twinG, shotgunG, minigunG, laserG]) => {
    styleMaterials(marineGltf.scene, 'player');
    styleMaterials(droidGltf.scene, 'enemy');
    styleMaterials(bossGltf.scene, 'boss');

    const marineH = measureModelHeight(marineGltf.scene);
    const droidH = measureModelHeight(droidGltf.scene);
    const bossH = measureModelHeight(bossGltf.scene);

    const rifleMesh = normalizeGun(rifleG, 0x38bdf8);
    const twinMesh = normalizeGun(twinG, 0x67e8f9);
    const shotgunMesh = normalizeGun(shotgunG, 0xf59e0b);
    const minigunMesh = normalizeGun(minigunG, 0xfacc15);
    const laserMesh = normalizeGun(laserG, 0xc084fc);

    return {
      marine: {
        scene: marineGltf.scene,
        animations: marineGltf.animations,
        normScale: 1.85 / marineH
      },
      droid: {
        scene: droidGltf.scene,
        animations: droidGltf.animations,
        normScale: 1.85 / droidH
      },
      boss: {
        scene: bossGltf.scene,
        animations: bossGltf.animations,
        normScale: 4.25 / bossH
      },
      guns: {
        rifle: rifleMesh,
        twin: twinMesh,
        shotgun: shotgunMesh,
        moto: rifleMesh.clone(),
        minigun: minigunMesh,
        laser: laserMesh
      }
    };
  });

  return cachedAssetsPromise;
}

export interface AnimatedRig {
  root: THREE.Group;
  modelWrapper: THREE.Group;
  mixer: THREE.AnimationMixer;
  setMode: (mode: 'run' | 'mount' | 'idle') => void;
  setWeapon: (kind: WeaponKind) => void;
  update: (dt: number) => void;
}

function findClip(clips: THREE.AnimationClip[], candidates: string[]): THREE.AnimationClip | null {
  for (const cand of candidates) {
    const exact = clips.find((c) => c.name === cand);
    if (exact) return exact;
    const partial = clips.find((c) => c.name.toLowerCase().includes(cand.toLowerCase()));
    if (partial) return partial;
  }
  return clips[0] ?? null;
}

export function instantiateAnimatedRig(
  template: CharacterTemplate,
  guns: Record<WeaponKind, THREE.Group> | null,
  team: 'player' | 'enemy' | 'boss',
  planetId: PlanetId = 'valkar'
): AnimatedRig {
  const root = new THREE.Group();
  const modelWrapper = new THREE.Group();
  const cloned = SkeletonUtils.clone(template.scene) as THREE.Group;

  if (team !== 'player' && planetId !== 'valkar') {
    styleMaterials(cloned, team, 0x38bdf8, planetId);
  }

  cloned.scale.setScalar(template.normScale);
  // Quaternius glTF characters face +Z; rotate PI so local -Z is forward
  cloned.rotation.y = Math.PI;
  modelWrapper.add(cloned);
  root.add(modelWrapper);

  // Subtle planet-distinct 3D silhouette ornaments for enemies & Boss Mech (never player Marine)
  let bossHalo: THREE.Mesh | null = null;
  if (team === 'boss' && planetId !== 'valkar') {
    if (planetId === 'kryos') {
      const spireMat = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
        roughness: 0.15,
        flatShading: true
      });
      for (const sx of [-1, 1]) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.35, 5), spireMat);
        spire.position.set(sx * 1.15, 3.85, 0.15);
        spire.rotation.z = sx * -0.35;
        modelWrapper.add(spire);
      }
    } else if (planetId === 'pyros') {
      const exhaustMat = new THREE.MeshStandardMaterial({
        color: 0x1c1412,
        roughness: 0.5,
        metalness: 0.7
      });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      for (const sx of [-1, 1]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.05, 8), exhaustMat);
        stack.position.set(sx * 1.1, 3.7, 0.35);
        stack.rotation.z = sx * -0.22;
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), coreMat);
        glow.position.set(sx * 1.22, 4.2, 0.35);
        modelWrapper.add(stack, glow);
      }
    } else {
      // 'nexo': rotating cyber halo ring behind Boss
      bossHalo = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.08, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xe879f9 })
      );
      bossHalo.position.set(0, 2.75, 0.55);
      modelWrapper.add(bossHalo);
    }
  } else if (team === 'enemy' && planetId !== 'valkar') {
    if (planetId === 'kryos') {
      const crest = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.44, 4),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      crest.position.set(0, 1.98, 0);
      modelWrapper.add(crest);
    } else if (planetId === 'pyros') {
      const crest = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.22, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      crest.position.set(0, 1.9, 0.12);
      modelWrapper.add(crest);
    } else {
      const ant = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      );
      ant.position.set(0, 2.02, 0);
      modelWrapper.add(ant);
    }
  }

  const mixer = new THREE.AnimationMixer(cloned);

  const runClip = findClip(
    template.animations,
    team === 'player'
      ? ['CharacterArmature|Run_Shoot', 'CharacterArmature|Run', 'Run', 'Walk']
      : team === 'boss'
        ? ['CharacterArmature|Shoot', 'CharacterArmature|Walk', 'CharacterArmature|Idle']
        : ['CharacterArmature|Run', 'CharacterArmature|Walk', 'Run', 'Walk']
  );
  const idleClip = findClip(
    template.animations,
    team === 'player'
      ? ['CharacterArmature|Idle_Gun_Pointing', 'CharacterArmature|Idle_Gun_Shoot', 'Idle']
      : ['CharacterArmature|Idle', 'Idle']
  );

  const runAction = runClip ? mixer.clipAction(runClip) : null;
  const idleAction = idleClip ? mixer.clipAction(idleClip) : null;

  if (runAction) {
    runAction.play();
    runAction.time = Math.random() * (runClip?.duration || 1);
  }

  let activeMode: 'run' | 'mount' | 'idle' = 'run';

  // Optional weapon swap mount inside chest/hand
  const weaponSocket = new THREE.Group();
  let currentWeapon: WeaponKind = 'rifle';
  if (guns && team === 'player') {
    const handNode = cloned.getObjectByName('Weapon') || cloned.getObjectByName('Hand.R');
    if (handNode) {
      // Weapon bone sits inside scaled-100 armature, so adjust inverse armature scale
      const invScale = 0.011;
      weaponSocket.scale.setScalar(invScale);
      weaponSocket.rotation.set(0, Math.PI / 2, -Math.PI / 2);
      handNode.add(weaponSocket);
      weaponSocket.add(guns.rifle.clone());
    }
  }

  return {
    root,
    modelWrapper,
    mixer,
    setMode(mode: 'run' | 'mount' | 'idle') {
      if (mode === activeMode) return;
      activeMode = mode;
      if (mode === 'run') {
        idleAction?.fadeOut(0.15);
        runAction?.reset().fadeIn(0.15).play();
      } else {
        runAction?.fadeOut(0.15);
        idleAction?.reset().fadeIn(0.15).play();
      }
    },
    setWeapon(kind: WeaponKind) {
      if (!guns || team !== 'player' || kind === currentWeapon) return;
      currentWeapon = kind;
      if (weaponSocket.parent) {
        weaponSocket.clear();
        weaponSocket.add(guns[kind].clone());
      }
    },
    update(dt: number) {
      mixer.update(dt);
      if (bossHalo) {
        bossHalo.rotation.z += dt * 1.8;
      }
    }
  };
}
