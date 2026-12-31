import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PlanetId } from './campaign';
import {
  createComicHeavyMechRig,
  createComicHumanMarineRig,
  createComicSpiderDroidRig
} from './comicModels';
import { getSciFiArmorTextures, getTechFrameTextures } from './textures';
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
    main: 0x1e3a5f,
    eye: 0xff3b3b,
    eyeEmissive: 0xef4444,
    lightgreen: 0x38bdf8,
    orange: 0xf59e0b,
    bossMain2: 0x172554,
    bossGrey: 0x475569,
    bossDark: 0x0f172a,
    bossEdge: 0x38bdf8,
    bossEdgeEmissive: 0x0284c7
  },
  pyros: {
    main: 0x9a3412,
    eye: 0xfef08a,
    eyeEmissive: 0xfacc15,
    lightgreen: 0xfde047,
    orange: 0xf97316,
    bossMain2: 0x573a32,
    bossGrey: 0x7c655e,
    bossDark: 0x2c1e1b,
    bossEdge: 0xfb923c,
    bossEdgeEmissive: 0xea580c
  },
  nexo: {
    main: 0x64748b,
    eye: 0xf0abfc,
    eyeEmissive: 0xd946ef,
    lightgreen: 0x22d3ee,
    orange: 0xa855f7,
    bossMain2: 0x334155,
    bossGrey: 0x94a3b8,
    bossDark: 0x1e293b,
    bossEdge: 0xe879f9,
    bossEdgeEmissive: 0xa855f7
  }
};

function styleMaterials(
  root: THREE.Object3D,
  team: 'player' | 'enemy' | 'boss' | 'gun',
  accentColor = 0x38bdf8,
  _planetId: PlanetId = 'valkar'
): void {
  const armorTex = getSciFiArmorTextures();
  const frameTex = getTechFrameTextures();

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
          mat.color.setHex(0x3166c4);
          mat.map = armorTex.map;
          mat.bumpMap = armorTex.bumpMap;
          mat.bumpScale = 0.025;
          mat.roughnessMap = armorTex.roughnessMap ?? null;
          mat.roughness = 0.42;
          mat.metalness = 0.52;
        } else if (name === 'black' || name === 'material') {
          mat.color.setHex(0x1b2434);
          mat.map = frameTex.map;
          mat.bumpMap = frameTex.bumpMap;
          mat.bumpScale = 0.022;
          mat.roughnessMap = frameTex.roughnessMap ?? null;
          mat.roughness = 0.62;
          mat.metalness = 0.34;
        } else if (name === 'accent' || name === 'blade_edge' || name === 'accent_dark') {
          mat.color.setHex(0x21498f);
          mat.map = armorTex.map;
          mat.bumpMap = armorTex.bumpMap;
          mat.bumpScale = 0.025;
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
          mat.roughness = 0.4;
          mat.metalness = 0.52;
        }
      } else if (team === 'gun') {
        if (name === 'main') {
          mat.color.setHex(0x283344);
          mat.bumpMap = frameTex.bumpMap;
          mat.bumpScale = 0.02;
          mat.roughnessMap = frameTex.roughnessMap ?? null;
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        } else if (name === 'accent' || name === 'light') {
          mat.color.setHex(accentColor);
          mat.emissive.setHex(accentColor);
          mat.emissiveIntensity = 1.4;
        }
        mat.roughness = 0.36;
        mat.metalness = 0.78;
      }
      return mat;
    });

    obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
  });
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

export function loadGameAssets(onProgress?: (ratio: number) => void): Promise<LoadedAssets> {
  if (cachedAssetsPromise) {
    if (onProgress) {
      void cachedAssetsPromise.then(() => onProgress(1)).catch(() => {});
    }
    return cachedAssetsPromise;
  }

  const urls = [
    './models/gun_rifle.glb',
    './models/gun_twin.glb',
    './models/gun_shotgun.glb',
    './models/gun_minigun.glb',
    './models/gun_laser.glb'
  ];
  let loadedCount = 0;
  const track = (url: string) =>
    loadGlb(url).then((glb) => {
      loadedCount += 1;
      onProgress?.(loadedCount / urls.length);
      return glb;
    });

  cachedAssetsPromise = Promise.all(urls.map(track)).then(([rifleG, twinG, shotgunG, minigunG, laserG]) => {
    const rifleMesh = normalizeGun(rifleG, 0x38bdf8);
    const twinMesh = normalizeGun(twinG, 0x67e8f9);
    const shotgunMesh = normalizeGun(shotgunG, 0xf59e0b);
    const minigunMesh = normalizeGun(minigunG, 0xfacc15);
    const laserMesh = normalizeGun(laserG, 0xc084fc);

    return {
      // Unused placeholders preserved for LoadedAssets compatibility; all rigs are procedural
      marine: {
        scene: new THREE.Group(),
        animations: [],
        normScale: 1
      },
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

export function instantiateAnimatedRig(
  _template: CharacterTemplate,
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
  return createComicHumanMarineRig(guns);
}
