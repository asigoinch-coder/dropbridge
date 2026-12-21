import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PlanetId } from './campaign';
import {
  attachComicMarineArmor,
  createComicHeavyMechRig,
  createComicSpiderDroidRig
} from './comicModels';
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

export const PLANET_ENEMY_PALETTES: Record<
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
          mat.color.setHex(0x2856a8);
          mat.roughness = 0.34;
          mat.metalness = 0.46;
        } else if (name === 'black' || name === 'material') {
          mat.color.setHex(0x141b26);
          mat.roughness = 0.62;
          mat.metalness = 0.25;
        } else if (name === 'accent' || name === 'blade_edge' || name === 'accent_dark') {
          mat.color.setHex(0x1b3a73);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
          mat.roughness = 0.38;
          mat.metalness = 0.48;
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
          mat.color.setHex(0x1d2633);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        } else if (name === 'accent' || name === 'light') {
          mat.color.setHex(accentColor);
          mat.emissive.setHex(accentColor);
          mat.emissiveIntensity = 1.4;
        }
        mat.roughness = 0.3;
        mat.metalness = 0.72;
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
  const scale = 0.8 / maxDim;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  // Quaternius guns typically point along +X or +Z; orient cleanly along -Z
  if (size.x >= size.z) {
    wrap.rotation.y = Math.PI / 2;
  } else {
    wrap.rotation.y = Math.PI;
  }
  wrap.add(model);

  // Crisp glowing plasma energy rail strip along the barrel matching comic Panel 3
  const railGeo = new THREE.BoxGeometry(0.036, 0.032, 0.44);
  const railMat = new THREE.MeshBasicMaterial({ color: accentColor });
  const rail = new THREE.Mesh(railGeo, railMat);
  if (size.x >= size.z) {
    rail.rotation.y = Math.PI / 2;
    rail.position.set(0.08, 0.075, 0);
  } else {
    rail.position.set(0, 0.075, 0.08);
  }
  wrap.add(rail);
  return wrap;
}

let cachedAssetsPromise: Promise<LoadedAssets> | null = null;

export function loadGameAssets(): Promise<LoadedAssets> {
  if (cachedAssetsPromise) return cachedAssetsPromise;

  cachedAssetsPromise = Promise.all([
    loadGlb('./models/marine_cyber.glb'),
    loadGlb('./models/gun_rifle.glb'),
    loadGlb('./models/gun_twin.glb'),
    loadGlb('./models/gun_shotgun.glb'),
    loadGlb('./models/gun_minigun.glb'),
    loadGlb('./models/gun_laser.glb')
  ]).then(([marineGltf, rifleG, twinG, shotgunG, minigunG, laserG]) => {
    styleMaterials(marineGltf.scene, 'player');

    const marineH = measureModelHeight(marineGltf.scene);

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
      // Unused placeholders preserved for LoadedAssets compatibility; comic rigs are procedural
      droid: {
        scene: new THREE.Group(),
        animations: [],
        normScale: 1
      },
      boss: {
        scene: new THREE.Group(),
        animations: [],
        normScale: 1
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
  if (team === 'enemy') {
    return createComicSpiderDroidRig(planetId);
  }
  if (team === 'boss') {
    return createComicHeavyMechRig(planetId);
  }

  const root = new THREE.Group();
  const modelWrapper = new THREE.Group();
  const cloned = SkeletonUtils.clone(template.scene) as THREE.Group;

  attachComicMarineArmor(cloned);

  cloned.scale.setScalar(template.normScale);
  // Quaternius glTF characters face +Z; rotate PI so local -Z is forward
  cloned.rotation.y = Math.PI;
  modelWrapper.add(cloned);
  root.add(modelWrapper);

  const mixer = new THREE.AnimationMixer(cloned);

  const runClip = findClip(template.animations, [
    'CharacterArmature|Run_Shoot',
    'CharacterArmature|Run',
    'Run',
    'Walk'
  ]);
  const idleClip = findClip(template.animations, [
    'CharacterArmature|Idle_Gun_Pointing',
    'CharacterArmature|Idle_Gun_Shoot',
    'Idle'
  ]);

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
  if (guns) {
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
      if (!guns || kind === currentWeapon) return;
      currentWeapon = kind;
      if (weaponSocket.parent) {
        weaponSocket.clear();
        weaponSocket.add(guns[kind].clone());
      }
    },
    update(dt: number) {
      mixer.update(dt);
    }
  };
}
