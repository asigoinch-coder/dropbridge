import * as THREE from 'three';
import type { PlanetId } from './campaign';
import type { AnimatedRig } from './assets';
import type { MarineSkinId } from './types';
import { PLANET_ENEMY_PALETTES } from './assets';
import {
  getSciFiArmorTextures,
  getTacticalFabricTextures,
  getTechFrameTextures
} from './textures';

// Shared geometry cache so 25+ active enemies / marines stay lightweight at 60 FPS
const sharedGeo = new Map<string, THREE.BufferGeometry>();
function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = sharedGeo.get(key);
  if (!g) {
    g = make();
    sharedGeo.set(key, g);
  }
  return g as T;
}

function shadowMesh(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Creates a chamfered/beveled polygon extruded centered on Z so mech armor reads sculpted, not boxy. */
function beveledPlate(
  pts: Array<[number, number]>,
  depth: number,
  bevelSize = 0.045,
  bevelThickness = 0.045
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness
  });
  g.center();
  return g;
}

// ---------------------------------------------------------------------------
// 1. Human Tactical Marine Armor & Live Multi-Skin System
// ---------------------------------------------------------------------------
interface MarineSkinPalette {
  armor: number;
  armorDark: number;
  fatigues: number;
  fatiguesDark: number;
  skin: number;
  glove: number;
  boot: number;
  charcoal: number;
  visor: number;
  visorEmissive: number;
  visorCore: number;
  pouch: number;
  pouchDark: number;
  buckle: number;
  accentTrim: number;
}

const MARINE_SKIN_PALETTES: Record<MarineSkinId, MarineSkinPalette> = {
  vanguard: {
    armor: 0x3472dc,
    armorDark: 0x214a96,
    fatigues: 0x3b4858,
    fatiguesDark: 0x2a3442,
    skin: 0xe0ab84,
    glove: 0x1f2633,
    boot: 0x2b2420,
    charcoal: 0x1b2433,
    visor: 0x38bdf8,
    visorEmissive: 0x0ea5e9,
    visorCore: 0x93f5ff,
    pouch: 0x9a7048,
    pouchDark: 0x6b4a2e,
    buckle: 0x94a3b8,
    accentTrim: 0x38bdf8
  },
  desert_commando: {
    armor: 0xc89a5b,
    armorDark: 0x8c6334,
    fatigues: 0x7c6a4d,
    fatiguesDark: 0x594b36,
    skin: 0xd69b72,
    glove: 0x3a2c20,
    boot: 0x4f3b26,
    charcoal: 0x2b241c,
    visor: 0xfbbf24,
    visorEmissive: 0xd97706,
    visorCore: 0xfef08a,
    pouch: 0x8a643d,
    pouchDark: 0x5c4328,
    buckle: 0xd6b888,
    accentTrim: 0xd4b483
  },
  arctic_ghost: {
    armor: 0xe8f1fa,
    armorDark: 0x93c5fd,
    fatigues: 0x647a92,
    fatiguesDark: 0x475569,
    skin: 0xe5b89a,
    glove: 0x334155,
    boot: 0x475569,
    charcoal: 0x253244,
    visor: 0x22d3ee,
    visorEmissive: 0x0284c7,
    visorCore: 0xcffafe,
    pouch: 0x64748b,
    pouchDark: 0x475569,
    buckle: 0xe2e8f0,
    accentTrim: 0xf1f5f9
  },
  crimson_ops: {
    armor: 0x272c36,
    armorDark: 0x991b1b,
    fatigues: 0x1c2028,
    fatiguesDark: 0x13161c,
    skin: 0xd8a17c,
    glove: 0x18181b,
    boot: 0x1a1616,
    charcoal: 0x14171f,
    visor: 0xff2a2a,
    visorEmissive: 0xdc2626,
    visorCore: 0xfca5a5,
    pouch: 0x3b2626,
    pouchDark: 0x261717,
    buckle: 0xef4444,
    accentTrim: 0xdc2626
  },
  cyber_ronin: {
    armor: 0x1e1b4b,
    armorDark: 0x7e22ce,
    fatigues: 0x23253e,
    fatiguesDark: 0x17182b,
    skin: 0xdba683,
    glove: 0x19162e,
    boot: 0x1e1a30,
    charcoal: 0x121024,
    visor: 0xe879f9,
    visorEmissive: 0xc026d3,
    visorCore: 0x67e8f9,
    pouch: 0x3b2656,
    pouchDark: 0x28183b,
    buckle: 0x22d3ee,
    accentTrim: 0xe879f9
  },
  golden_commander: {
    armor: 0xf1f5f9,
    armorDark: 0xd99b1e,
    fatigues: 0x1e2d4d,
    fatiguesDark: 0x15203a,
    skin: 0xdfa984,
    glove: 0x2b241d,
    boot: 0x292018,
    charcoal: 0x1d2433,
    visor: 0xfacc15,
    visorEmissive: 0xd97706,
    visorCore: 0xfef9c3,
    pouch: 0x996f24,
    pouchDark: 0x6e4f16,
    buckle: 0xfacc15,
    accentTrim: 0xb91c1c
  }
};

let marineMatsCache: {
  cobalt: THREE.MeshStandardMaterial;
  cobaltDark: THREE.MeshStandardMaterial;
  fatigues: THREE.MeshStandardMaterial;
  fatiguesDark: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  glove: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  charcoal: THREE.MeshStandardMaterial;
  visor: THREE.MeshStandardMaterial;
  visorCore: THREE.MeshBasicMaterial;
  pouch: THREE.MeshStandardMaterial;
  pouchDark: THREE.MeshStandardMaterial;
  buckle: THREE.MeshStandardMaterial;
  accentTrim: THREE.MeshStandardMaterial;
} | null = null;

let activeMarineSkinId: MarineSkinId = 'vanguard';
const skinAccessoryRegistry = new Set<THREE.Object3D>();

function registerSkinAccessory(obj: THREE.Object3D, skinId: MarineSkinId): void {
  obj.userData.skinOnly = skinId;
  obj.visible = activeMarineSkinId === skinId;
  skinAccessoryRegistry.add(obj);
}

function getMarineMats() {
  if (marineMatsCache) return marineMatsCache;
  const armorTex = getSciFiArmorTextures();
  const frameTex = getTechFrameTextures();
  const fabricTex = getTacticalFabricTextures();
  marineMatsCache = {
    cobalt: new THREE.MeshStandardMaterial({
      color: 0x3472dc,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.028,
      roughnessMap: armorTex.roughnessMap,
      roughness: 0.44,
      metalness: 0.54
    }),
    cobaltDark: new THREE.MeshStandardMaterial({
      color: 0x214a96,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.028,
      roughnessMap: armorTex.roughnessMap,
      roughness: 0.46,
      metalness: 0.56
    }),
    fatigues: new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      map: fabricTex.map,
      bumpMap: fabricTex.bumpMap,
      bumpScale: 0.028,
      roughness: 0.88,
      metalness: 0.04
    }),
    fatiguesDark: new THREE.MeshStandardMaterial({
      color: 0x2a3442,
      map: fabricTex.map,
      bumpMap: fabricTex.bumpMap,
      bumpScale: 0.028,
      roughness: 0.9,
      metalness: 0.04
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xe0ab84,
      roughness: 0.76,
      metalness: 0.0
    }),
    glove: new THREE.MeshStandardMaterial({
      color: 0x1f2633,
      roughness: 0.65,
      metalness: 0.12
    }),
    boot: new THREE.MeshStandardMaterial({
      color: 0x2b2420,
      roughness: 0.78,
      metalness: 0.12
    }),
    charcoal: new THREE.MeshStandardMaterial({
      color: 0x1b2433,
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.024,
      roughnessMap: frameTex.roughnessMap,
      roughness: 0.62,
      metalness: 0.42
    }),
    visor: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.55,
      roughness: 0.12,
      metalness: 0.4
    }),
    visorCore: new THREE.MeshBasicMaterial({ color: 0x93f5ff }),
    pouch: new THREE.MeshStandardMaterial({
      color: 0x9a7048,
      map: fabricTex.map,
      bumpMap: fabricTex.bumpMap,
      bumpScale: 0.032,
      roughness: 0.84,
      metalness: 0.06
    }),
    pouchDark: new THREE.MeshStandardMaterial({
      color: 0x6b4a2e,
      map: fabricTex.map,
      bumpMap: fabricTex.bumpMap,
      bumpScale: 0.032,
      roughness: 0.88,
      metalness: 0.05
    }),
    buckle: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.82
    }),
    accentTrim: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.52,
      metalness: 0.18,
      side: THREE.DoubleSide
    })
  };
  return marineMatsCache;
}

/** Instantly swaps colors & skin-exclusive 3D accessories across all pooled & spawned Marines. */
export function applyMarineSkin(skinId: MarineSkinId): void {
  activeMarineSkinId = MARINE_SKIN_PALETTES[skinId] ? skinId : 'vanguard';
  const pal = MARINE_SKIN_PALETTES[activeMarineSkinId];
  const m = getMarineMats();
  m.cobalt.color.setHex(pal.armor);
  m.cobaltDark.color.setHex(pal.armorDark);
  m.fatigues.color.setHex(pal.fatigues);
  m.fatiguesDark.color.setHex(pal.fatiguesDark);
  m.skin.color.setHex(pal.skin);
  m.glove.color.setHex(pal.glove);
  m.boot.color.setHex(pal.boot);
  m.charcoal.color.setHex(pal.charcoal);
  m.visor.color.setHex(pal.visor);
  m.visor.emissive.setHex(pal.visorEmissive);
  m.visorCore.color.setHex(pal.visorCore);
  m.pouch.color.setHex(pal.pouch);
  m.pouchDark.color.setHex(pal.pouchDark);
  m.buckle.color.setHex(pal.buckle);
  m.accentTrim.color.setHex(pal.accentTrim);

  for (const acc of skinAccessoryRegistry) {
    if (!acc.parent) {
      skinAccessoryRegistry.delete(acc);
      continue;
    }
    acc.visible = acc.userData.skinOnly === activeMarineSkinId;
  }
}

/**
 * Replaces the robotic GLB body meshes with sculpted human anatomy (visible skin arms,
 * neck, hands, cloth tactical trousers, combat boots) + modular tactical armor & skins,
 * preserving CharacterArmature's smooth skeletal Run_Shoot / Idle_Gun_Pointing animations.
 */
function findBone(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return root.getObjectByName(name) || root.getObjectByName(name.replace(/\./g, ''));
}

export function attachComicMarineArmor(clonedGlb: THREE.Group): void {
  const m = getMarineMats();

  // Hide ALL robotic GLB meshes (GLTFLoader strips dots, e.g. Cube.009 -> Cube009); keep only CharacterArmature bones
  clonedGlb.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.visible = false;
    }
  });

  // Bone space sits inside CharacterArmature scaled 100x -> 0.01 inverse scale ≈ raw meters
  const INV_SCALE = 0.01;

  // --- Neck: Visible Warm Human Skin Neck ---
  const neckBone = findBone(clonedGlb, 'Neck');
  if (neckBone) {
    const nWrap = new THREE.Group();
    nWrap.scale.setScalar(INV_SCALE);
    const neckMesh = shadowMesh(
      new THREE.Mesh(geo('human_neck', () => new THREE.CylinderGeometry(0.064, 0.072, 0.145, 10)), m.skin)
    );
    neckMesh.position.set(0, 0.055, 0);
    nWrap.add(neckMesh);
    neckBone.add(nWrap);
  }

  // --- Head: Sculpted Tactical Combat Helmet + Visible Human Jaw/Nape + Skin Accessories ---
  const headBone = findBone(clonedGlb, 'Head');
  if (headBone) {
    const wrap = new THREE.Group();
    wrap.scale.setScalar(INV_SCALE);
    wrap.position.set(0, 0.00115, 0.00005);

    // Visible human lower jaw & nape of neck beneath the combat helmet rim
    const nape = shadowMesh(
      new THREE.Mesh(geo('human_nape', () => new THREE.CylinderGeometry(0.095, 0.078, 0.095, 10)), m.skin)
    );
    nape.position.set(0, -0.088, -0.02);
    wrap.add(nape);

    const jaw = shadowMesh(
      new THREE.Mesh(geo('human_jaw', () => new THREE.SphereGeometry(0.095, 10, 8)), m.skin)
    );
    jaw.scale.set(0.95, 0.65, 1.0);
    jaw.position.set(0, -0.068, 0.062);
    wrap.add(jaw);

    const dome = shadowMesh(
      new THREE.Mesh(geo('marine_helm_dome', () => new THREE.SphereGeometry(0.142, 14, 12)), m.cobalt)
    );
    dome.scale.set(0.98, 1.04, 1.08);
    dome.position.set(0, 0.025, -0.008);

    const brow = shadowMesh(
      new THREE.Mesh(geo('marine_helm_brow', () => new THREE.BoxGeometry(0.245, 0.068, 0.14)), m.cobalt)
    );
    brow.position.set(0, 0.062, 0.088);
    brow.rotation.x = 0.14;

    const topCrest = shadowMesh(
      new THREE.Mesh(geo('marine_helm_crest', () => new THREE.BoxGeometry(0.068, 0.048, 0.25)), m.cobaltDark)
    );
    topCrest.position.set(0, 0.162, -0.012);

    const faceRecess = new THREE.Mesh(
      geo('marine_helm_face', () => new THREE.BoxGeometry(0.19, 0.12, 0.06)),
      m.charcoal
    );
    faceRecess.position.set(0, 0.006, 0.118);

    // Glowing cyan T/diamond visor
    const visorBar = new THREE.Mesh(
      geo('marine_visor_bar', () => new THREE.BoxGeometry(0.175, 0.048, 0.03)),
      m.visor
    );
    visorBar.position.set(0, 0.022, 0.138);

    const visorMid = new THREE.Mesh(
      geo('marine_visor_mid', () => new THREE.BoxGeometry(0.072, 0.084, 0.03)),
      m.visorCore
    );
    visorMid.position.set(0, 0.005, 0.142);

    // Cheek & chin breather armor
    for (const sx of [-1, 1]) {
      const cheek = shadowMesh(
        new THREE.Mesh(geo('marine_helm_cheek', () => new THREE.BoxGeometry(0.062, 0.095, 0.11)), m.cobalt)
      );
      cheek.position.set(sx * 0.115, -0.032, 0.078);
      cheek.rotation.y = sx * -0.25;
      wrap.add(cheek);

      const earPod = shadowMesh(
        new THREE.Mesh(geo('marine_helm_ear', () => new THREE.CylinderGeometry(0.048, 0.048, 0.036, 8)), m.cobaltDark)
      );
      earPod.rotation.z = Math.PI / 2;
      earPod.position.set(sx * 0.142, 0.008, 0.0);
      wrap.add(earPod);
    }

    const chinGuard = shadowMesh(
      new THREE.Mesh(geo('marine_helm_chin', () => new THREE.BoxGeometry(0.11, 0.055, 0.095)), m.charcoal)
    );
    chinGuard.position.set(0, -0.072, 0.105);

    // Rear helmet vent pack (heroic silhouette from behind in runner camera)
    const rearVent = shadowMesh(
      new THREE.Mesh(geo('marine_helm_rear', () => new THREE.BoxGeometry(0.14, 0.1, 0.068)), m.cobaltDark)
    );
    rearVent.position.set(0, 0.015, -0.14);
    const rearLight = new THREE.Mesh(
      geo('marine_helm_rear_light', () => new THREE.BoxGeometry(0.068, 0.014, 0.014)),
      m.visor
    );
    rearLight.position.set(0, 0.036, -0.174);

    wrap.add(dome, brow, topCrest, faceRecess, visorBar, visorMid, chinGuard, rearVent, rearLight);

    // Skin-exclusive helmet accessories
    const crimsonNvg = new THREE.Group();
    for (const ox of [-0.072, -0.024, 0.024, 0.072]) {
      const lens = new THREE.Mesh(
        geo('nvg_lens', () => new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8)),
        m.visor
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(ox, 0.088, 0.165);
      crimsonNvg.add(lens);
    }
    registerSkinAccessory(crimsonNvg, 'crimson_ops');
    wrap.add(crimsonNvg);

    const roninFin = new THREE.Mesh(
      geo('ronin_fin', () => new THREE.BoxGeometry(0.022, 0.16, 0.24)),
      m.visor
    );
    roninFin.position.set(0, 0.21, -0.04);
    roninFin.rotation.x = -0.25;
    registerSkinAccessory(roninFin, 'cyber_ronin');
    wrap.add(roninFin);

    const goldPlume = new THREE.Mesh(
      geo('gold_plume', () => new THREE.BoxGeometry(0.045, 0.095, 0.26)),
      m.visor
    );
    goldPlume.position.set(0, 0.2, -0.025);
    goldPlume.rotation.x = -0.14;
    registerSkinAccessory(goldPlume, 'golden_commander');
    wrap.add(goldPlume);

    headBone.add(wrap);
  }

  // --- Abdomen / Torso: Fitted Cloth Tactical Shirt connecting belt to chestplate ---
  const abdomenBone = findBone(clonedGlb, 'Abdomen');
  if (abdomenBone) {
    const aWrap = new THREE.Group();
    aWrap.scale.setScalar(INV_SCALE);
    const waist = shadowMesh(
      new THREE.Mesh(geo('human_waist', () => new THREE.CylinderGeometry(0.145, 0.132, 0.24, 12)), m.fatigues)
    );
    waist.scale.set(1.06, 1.0, 0.84);
    waist.position.set(0, 0.075, 0);
    aWrap.add(waist);
    abdomenBone.add(aWrap);
  }

  // --- Chest: Angular Cobalt Chestplate + Armored Back Power-Pack + Layered Pauldrons ---
  const chestBone = findBone(clonedGlb, 'Chest');
  if (chestBone) {
    const wrap = new THREE.Group();
    wrap.scale.setScalar(INV_SCALE);

    // Front chestplate
    const chestCore = shadowMesh(
      new THREE.Mesh(geo('marine_chest_core', () => new THREE.BoxGeometry(0.32, 0.25, 0.12)), m.cobalt)
    );
    chestCore.position.set(0, 0.04, 0.095);

    for (const sx of [-1, 1]) {
      const pec = shadowMesh(
        new THREE.Mesh(geo('marine_chest_pec', () => new THREE.BoxGeometry(0.145, 0.14, 0.065)), m.cobalt)
      );
      pec.position.set(sx * 0.088, 0.075, 0.15);
      pec.rotation.y = sx * -0.18;
      pec.rotation.x = -0.12;
      wrap.add(pec);
    }

    const sternum = new THREE.Mesh(
      geo('marine_sternum', () => new THREE.BoxGeometry(0.045, 0.21, 0.045)),
      m.charcoal
    );
    sternum.position.set(0, 0.055, 0.155);

    const collar = shadowMesh(
      new THREE.Mesh(geo('marine_collar', () => new THREE.CylinderGeometry(0.14, 0.17, 0.065, 10)), m.cobaltDark)
    );
    collar.position.set(0, 0.175, 0.015);

    // Armored Back Power-Pack (sculpted twin vents + thin cyan energy slit, prominent in runner mode)
    const packBody = shadowMesh(
      new THREE.Mesh(
        geo('marine_pack_body_v2', () =>
          beveledPlate(
            [
              [-0.12, -0.12],
              [0.12, -0.12],
              [0.14, 0.08],
              [0.09, 0.14],
              [-0.09, 0.14],
              [-0.14, 0.08]
            ],
            0.095,
            0.022,
            0.022
          )
        ),
        m.cobalt
      )
    );
    packBody.position.set(0, 0.056, -0.145);

    const packCoreFrame = new THREE.Mesh(
      geo('marine_pack_frame', () => new THREE.BoxGeometry(0.068, 0.17, 0.026)),
      m.charcoal
    );
    packCoreFrame.position.set(0, 0.052, -0.212);

    const packCore = new THREE.Mesh(
      geo('marine_pack_core_v2', () => new THREE.BoxGeometry(0.032, 0.125, 0.022)),
      m.visor
    );
    packCore.position.set(0, 0.052, -0.22);

    for (const sx of [-1, 1]) {
      const vent = shadowMesh(
        new THREE.Mesh(geo('marine_pack_vent_v2', () => new THREE.BoxGeometry(0.062, 0.21, 0.075)), m.cobaltDark)
      );
      vent.position.set(sx * 0.098, 0.064, -0.168);
      vent.rotation.z = sx * 0.08;
      const exhaust = new THREE.Mesh(
        geo('marine_pack_exhaust', () => new THREE.CylinderGeometry(0.028, 0.038, 0.055, 8)),
        m.charcoal
      );
      exhaust.position.set(sx * 0.098, -0.062, -0.168);
      wrap.add(vent, exhaust);
    }

    wrap.add(packCoreFrame);

    // Compact Layered Shoulder Pauldrons so muscular human arms show clearly below
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Group();
      pauldron.position.set(sx * 0.205, 0.072, 0.005);
      pauldron.rotation.z = sx * -0.28;

      const shell = shadowMesh(
        new THREE.Mesh(
          geo('marine_pauldron_shell', () => new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)),
          m.cobalt
        )
      );
      shell.scale.set(0.92, 0.8, 1.0);

      const trim = shadowMesh(
        new THREE.Mesh(geo('marine_pauldron_trim', () => new THREE.BoxGeometry(0.21, 0.036, 0.225)), m.charcoal)
      );
      trim.position.y = -0.024;

      const ridge = shadowMesh(
        new THREE.Mesh(geo('marine_pauldron_ridge', () => new THREE.BoxGeometry(0.165, 0.036, 0.072)), m.cobaltDark)
      );
      ridge.position.set(0, 0.06, 0);

      pauldron.add(shell, trim, ridge);
      wrap.add(pauldron);
    }

    wrap.add(chestCore, sternum, collar, packBody, packCore);

    // Skin-exclusive torso / shoulder accessories
    const desertScarf = new THREE.Mesh(
      geo('desert_scarf', () => new THREE.TorusGeometry(0.155, 0.046, 8, 14)),
      m.accentTrim
    );
    desertScarf.rotation.x = Math.PI / 2;
    desertScarf.position.set(0, 0.165, 0.01);
    registerSkinAccessory(desertScarf, 'desert_commando');
    wrap.add(desertScarf);

    const arcticCollar = new THREE.Mesh(
      geo('arctic_collar', () => new THREE.TorusGeometry(0.172, 0.056, 8, 14)),
      m.accentTrim
    );
    arcticCollar.rotation.x = Math.PI / 2;
    arcticCollar.position.set(0, 0.165, 0.005);
    registerSkinAccessory(arcticCollar, 'arctic_ghost');
    wrap.add(arcticCollar);

    const crimsonFins = new THREE.Group();
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(
        geo('crimson_fin', () => new THREE.BoxGeometry(0.025, 0.22, 0.12)),
        m.visor
      );
      fin.position.set(sx * 0.24, 0.18, -0.08);
      fin.rotation.z = sx * -0.3;
      fin.rotation.x = -0.35;
      crimsonFins.add(fin);
    }
    registerSkinAccessory(crimsonFins, 'crimson_ops');
    wrap.add(crimsonFins);

    const commanderCape = new THREE.Mesh(
      geo('commander_cape', () => new THREE.PlaneGeometry(0.38, 0.72, 2, 2)),
      m.accentTrim
    );
    commanderCape.position.set(0, -0.19, -0.24);
    commanderCape.rotation.x = 0.26;
    registerSkinAccessory(commanderCape, 'golden_commander');
    wrap.add(commanderCape);

    chestBone.add(wrap);
  }

  // --- Hips: Tactical Utility Belt with Warm-Tan Ammo Pouches ---
  const hipsBone = findBone(clonedGlb, 'Hips') || findBone(clonedGlb, 'Abdomen');
  if (hipsBone) {
    const wrap = new THREE.Group();
    wrap.scale.setScalar(INV_SCALE);
    wrap.position.set(0, 0.00045, 0);

    const belt = shadowMesh(
      new THREE.Mesh(geo('marine_belt', () => new THREE.CylinderGeometry(0.148, 0.152, 0.068, 12)), m.charcoal)
    );
    belt.scale.set(1.12, 1.0, 0.88);
    wrap.add(belt);

    const buckle = shadowMesh(
      new THREE.Mesh(geo('marine_belt_buckle', () => new THREE.BoxGeometry(0.082, 0.058, 0.036)), m.buckle)
    );
    buckle.position.set(0, 0, 0.138);
    wrap.add(buckle);

    // 5 warm-tan/brown rectangular ammo pouches wrapping front, sides & rear
    const pouchAngles = [-1.95, -0.95, 0.95, 1.95, Math.PI];
    for (const ang of pouchAngles) {
      const pGroup = new THREE.Group();
      const rx = 0.15;
      const rz = 0.122;
      pGroup.position.set(Math.sin(ang) * rx, -0.008, Math.cos(ang) * rz);
      pGroup.rotation.y = ang;

      const body = shadowMesh(
        new THREE.Mesh(geo('marine_pouch_body', () => new THREE.BoxGeometry(0.072, 0.092, 0.052)), m.pouch)
      );
      const flap = shadowMesh(
        new THREE.Mesh(geo('marine_pouch_flap', () => new THREE.BoxGeometry(0.076, 0.032, 0.056)), m.pouchDark)
      );
      flap.position.set(0, 0.036, 0.004);
      pGroup.add(body, flap);
      wrap.add(pGroup);
    }

    // Solid cloth tactical pelvis beneath the belt so hips look human & seamless
    const pelvisMesh = shadowMesh(
      new THREE.Mesh(geo('human_pelvis', () => new THREE.SphereGeometry(0.155, 12, 10)), m.fatiguesDark)
    );
    pelvisMesh.scale.set(1.06, 0.78, 0.85);
    pelvisMesh.position.set(0, -0.045, 0);
    wrap.add(pelvisMesh);

    hipsBone.add(wrap);
  }

  // --- Human Arms (short tactical sleeve + exposed skin bicep & forearm + fingerless glove) ---
  for (const side of ['L', 'R'] as const) {
    const upperArm = findBone(clonedGlb, `UpperArm.${side}`);
    if (upperArm) {
      const wrap = new THREE.Group();
      wrap.scale.setScalar(INV_SCALE);

      const sleeve = shadowMesh(
        new THREE.Mesh(geo('human_sleeve', () => new THREE.CylinderGeometry(0.072, 0.068, 0.1, 10)), m.fatigues)
      );
      sleeve.position.set(0, 0.05, 0);

      const bicep = shadowMesh(
        new THREE.Mesh(geo('human_bicep', () => new THREE.CylinderGeometry(0.064, 0.056, 0.145, 10)), m.skin)
      );
      bicep.position.set(0, 0.17, 0);

      const elbow = shadowMesh(
        new THREE.Mesh(geo('human_elbow', () => new THREE.SphereGeometry(0.055, 10, 8)), m.skin)
      );
      elbow.position.set(0, 0.24, 0);

      wrap.add(sleeve, bicep, elbow);
      upperArm.add(wrap);
    }

    const lowerArm = findBone(clonedGlb, `LowerArm.${side}`);
    if (lowerArm) {
      const wrap = new THREE.Group();
      wrap.scale.setScalar(INV_SCALE);

      const forearm = shadowMesh(
        new THREE.Mesh(geo('human_forearm', () => new THREE.CylinderGeometry(0.054, 0.043, 0.23, 10)), m.skin)
      );
      forearm.position.set(0, 0.11, 0);

      const bracer = shadowMesh(
        new THREE.Mesh(geo('human_bracer', () => new THREE.CylinderGeometry(0.049, 0.045, 0.072, 10)), m.glove)
      );
      bracer.position.set(0, 0.235, 0);

      const roninRing = new THREE.Mesh(
        geo('ronin_arm_ring', () => new THREE.TorusGeometry(0.052, 0.009, 6, 12)),
        m.visor
      );
      roninRing.rotation.x = Math.PI / 2;
      roninRing.position.set(0, 0.175, 0);
      registerSkinAccessory(roninRing, 'cyber_ronin');

      wrap.add(forearm, bracer, roninRing);
      lowerArm.add(wrap);
    }

    const hand = findBone(clonedGlb, `Hand.${side}`);
    if (hand) {
      const wrap = new THREE.Group();
      wrap.scale.setScalar(INV_SCALE);

      const palm = shadowMesh(
        new THREE.Mesh(geo('human_palm', () => new THREE.BoxGeometry(0.072, 0.068, 0.052)), m.glove)
      );
      palm.position.set(0, 0.03, 0);

      const fingers = shadowMesh(
        new THREE.Mesh(geo('human_fingers', () => new THREE.BoxGeometry(0.066, 0.054, 0.044)), m.skin)
      );
      fingers.position.set(0, 0.078, 0.006);

      wrap.add(palm, fingers);
      hand.add(wrap);
    }
  }

  // --- Human Legs (athletic cloth tactical trousers + knee pads + military combat boots) ---
  for (const side of ['L', 'R'] as const) {
    const upperLeg = findBone(clonedGlb, `UpperLeg.${side}`);
    if (upperLeg) {
      const wrap = new THREE.Group();
      wrap.scale.setScalar(INV_SCALE);

      const hipCap = shadowMesh(
        new THREE.Mesh(geo('human_hip_cap', () => new THREE.SphereGeometry(0.1, 10, 8)), m.fatiguesDark)
      );
      hipCap.position.set(0, 0.02, 0);

      const thigh = shadowMesh(
        new THREE.Mesh(geo('human_thigh', () => new THREE.CylinderGeometry(0.102, 0.08, 0.305, 12)), m.fatigues)
      );
      thigh.position.set(0, 0.168, 0);

      const holsterStrap = new THREE.Mesh(
        geo('human_thigh_strap', () => new THREE.CylinderGeometry(0.094, 0.09, 0.038, 12)),
        m.pouchDark
      );
      holsterStrap.position.set(0, 0.145, 0);

      wrap.add(hipCap, thigh, holsterStrap);
      upperLeg.add(wrap);
    }

    const lowerLeg = findBone(clonedGlb, `LowerLeg.${side}`);
    if (lowerLeg) {
      const wrap = new THREE.Group();
      wrap.scale.setScalar(INV_SCALE);

      const kneePad = shadowMesh(
        new THREE.Mesh(geo('human_knee_pad', () => new THREE.SphereGeometry(0.082, 10, 8)), m.charcoal)
      );
      kneePad.position.set(0, 0.015, 0);

      const calf = shadowMesh(
        new THREE.Mesh(geo('human_calf', () => new THREE.CylinderGeometry(0.078, 0.06, 0.22, 10)), m.fatigues)
      );
      calf.position.set(0, 0.13, 0);

      const bootShaft = shadowMesh(
        new THREE.Mesh(geo('human_boot_shaft', () => new THREE.CylinderGeometry(0.066, 0.066, 0.13, 10)), m.boot)
      );
      bootShaft.position.set(0, 0.275, 0);

      const bootSole = shadowMesh(
        new THREE.Mesh(geo('human_boot_sole_round', () => new THREE.CylinderGeometry(0.068, 0.084, 0.065, 10)), m.charcoal)
      );
      bootSole.position.set(0, 0.345, 0);

      wrap.add(kneePad, calf, bootShaft, bootSole);
      lowerLeg.add(wrap);
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Crimson 6-Legged Mechanical Spider-Droid (matches Panels 1 & 2)
// ---------------------------------------------------------------------------
interface SpiderMats {
  carapace: THREE.MeshStandardMaterial;
  carapaceDark: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  eye: THREE.MeshStandardMaterial;
  eyeCore: THREE.MeshBasicMaterial;
}

const spiderMatsCache = new Map<PlanetId, SpiderMats>();

function getSpiderMats(planetId: PlanetId): SpiderMats {
  const cached = spiderMatsCache.get(planetId);
  if (cached) return cached;
  const pal = PLANET_ENEMY_PALETTES[planetId];
  const isValkar = planetId === 'valkar';
  const armorTex = getSciFiArmorTextures();
  const frameTex = getTechFrameTextures();
  const mats: SpiderMats = {
    carapace: new THREE.MeshStandardMaterial({
      color: isValkar ? 0xb5202a : pal.main,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.036,
      roughnessMap: armorTex.roughnessMap,
      roughness: 0.36,
      metalness: 0.52
    }),
    carapaceDark: new THREE.MeshStandardMaterial({
      color: isValkar ? 0x7a141c : pal.orange,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.036,
      roughnessMap: armorTex.roughnessMap,
      roughness: 0.4,
      metalness: 0.56
    }),
    frame: new THREE.MeshStandardMaterial({
      color: isValkar ? 0x2e3542 : pal.bossDark,
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.03,
      roughnessMap: frameTex.roughnessMap,
      roughness: 0.46,
      metalness: 0.78
    }),
    eye: new THREE.MeshStandardMaterial({
      color: pal.eye,
      emissive: pal.eyeEmissive,
      emissiveIntensity: 2.0,
      roughness: 0.1
    }),
    eyeCore: new THREE.MeshBasicMaterial({ color: isValkar ? 0xff7070 : pal.eye })
  };
  spiderMatsCache.set(planetId, mats);
  return mats;
}

interface SpiderLegPivot {
  hip: THREE.Group;
  knee: THREE.Group;
  baseYaw: number;
  baseHipRoll: number;
  phase: number;
}

/**
 * Sculpted 6-Legged Mechanical Spider-Droid facing local -Z.
 * Grounded cleanly at y = 0, height ~1.32, leg span ~1.65.
 */
export function createComicSpiderDroidRig(planetId: PlanetId): AnimatedRig {
  const m = getSpiderMats(planetId);
  const root = new THREE.Group();
  const modelWrapper = new THREE.Group();
  root.add(modelWrapper);

  const chassis = new THREE.Group();
  chassis.position.y = 0.68;
  modelWrapper.add(chassis);

  // Armored ovoid segmented abdomen
  const abdomen = shadowMesh(
    new THREE.Mesh(geo('sp_abdomen', () => new THREE.SphereGeometry(0.46, 14, 10)), m.carapace)
  );
  abdomen.scale.set(0.96, 0.78, 1.32);
  abdomen.position.set(0, 0.08, 0.16);
  chassis.add(abdomen);

  // 3 dorsal segmented carapace ribs across abdomen
  for (let i = 0; i < 3; i++) {
    const rib = shadowMesh(
      new THREE.Mesh(
        geo('sp_rib', () => new THREE.TorusGeometry(0.39, 0.055, 6, 12, Math.PI)),
        i === 1 ? m.carapaceDark : m.frame
      )
    );
    rib.position.set(0, 0.06, -0.02 + i * 0.22);
    rib.scale.set(1.02 - i * 0.09, 0.88 - i * 0.06, 1.0);
    chassis.add(rib);
  }

  // Rear dark-steel thruster/vent housing
  const rearHousing = shadowMesh(
    new THREE.Mesh(geo('sp_rear', () => new THREE.CylinderGeometry(0.18, 0.24, 0.22, 8)), m.frame)
  );
  rearHousing.rotation.x = Math.PI / 2;
  rearHousing.position.set(0, 0.04, 0.72);
  chassis.add(rearHousing);

  // Underbelly chassis block
  const belly = shadowMesh(
    new THREE.Mesh(geo('sp_belly', () => new THREE.BoxGeometry(0.56, 0.26, 0.78)), m.frame)
  );
  belly.position.set(0, -0.1, 0.04);
  chassis.add(belly);

  // Forward armored cephalothorax head brow facing -Z
  const brow = shadowMesh(
    new THREE.Mesh(geo('sp_brow', () => new THREE.SphereGeometry(0.33, 12, 8)), m.carapaceDark)
  );
  brow.scale.set(1.08, 0.72, 0.95);
  brow.position.set(0, -0.01, -0.34);
  chassis.add(brow);

  // Faceplate sensor cluster: 1 large center crimson eye + 4 flanking sensor eyes
  const eyeCenter = new THREE.Mesh(
    geo('sp_eye_main', () => new THREE.SphereGeometry(0.088, 10, 8)),
    m.eyeCore
  );
  eyeCenter.position.set(0, -0.02, -0.62);
  chassis.add(eyeCenter);

  const eyeRing = new THREE.Mesh(
    geo('sp_eye_ring', () => new THREE.TorusGeometry(0.095, 0.022, 6, 12)),
    m.frame
  );
  eyeRing.position.set(0, -0.02, -0.605);
  chassis.add(eyeRing);

  const flankSpecs: Array<[number, number, number]> = [
    [-0.145, 0.04, -0.58],
    [0.145, 0.04, -0.58],
    [-0.19, -0.055, -0.53],
    [0.19, -0.055, -0.53]
  ];
  for (const [ex, ey, ez] of flankSpecs) {
    const eye = new THREE.Mesh(
      geo('sp_eye_small', () => new THREE.SphereGeometry(0.042, 8, 6)),
      m.eye
    );
    eye.position.set(ex, ey, ez);
    chassis.add(eye);
  }

  // Twin angled dark-steel mandible pincers
  for (const sx of [-1, 1]) {
    const mand = shadowMesh(
      new THREE.Mesh(geo('sp_mandible', () => new THREE.ConeGeometry(0.06, 0.28, 6)), m.frame)
    );
    mand.position.set(sx * 0.14, -0.17, -0.58);
    mand.rotation.x = -Math.PI * 0.56;
    mand.rotation.z = sx * 0.34;
    chassis.add(mand);
  }

  // Subtle biome crest ornament on non-Valkar planets
  if (planetId === 'kryos') {
    const crest = new THREE.Mesh(
      geo('sp_crest_kryos', () => new THREE.ConeGeometry(0.14, 0.42, 4)),
      m.eye
    );
    crest.position.set(0, 0.56, 0.12);
    chassis.add(crest);
  } else if (planetId === 'pyros') {
    const crest = new THREE.Mesh(
      geo('sp_crest_pyros', () => new THREE.BoxGeometry(0.32, 0.2, 0.22)),
      m.eye
    );
    crest.position.set(0, 0.5, 0.16);
    chassis.add(crest);
  } else if (planetId === 'nexo') {
    const crest = new THREE.Mesh(
      geo('sp_crest_nexo', () => new THREE.OctahedronGeometry(0.14, 0)),
      m.eye
    );
    crest.position.set(0, 0.58, 0.12);
    chassis.add(crest);
  }

  // 6 Articulated 3-segment mechanical spider legs (tripod gait: L0,R1,L2 vs R0,L1,R2)
  const legs: SpiderLegPivot[] = [];
  const legDefs: Array<{ side: -1 | 1; z: number; yaw: number; phase: number }> = [
    { side: -1, z: -0.22, yaw: 0.56, phase: 0 },
    { side: 1, z: -0.22, yaw: -0.56, phase: Math.PI },
    { side: -1, z: 0.05, yaw: 0.04, phase: Math.PI },
    { side: 1, z: 0.05, yaw: -0.04, phase: 0 },
    { side: -1, z: 0.32, yaw: -0.58, phase: 0 },
    { side: 1, z: 0.32, yaw: 0.58, phase: Math.PI }
  ];

  for (const def of legDefs) {
    const s = def.side;
    const hip = new THREE.Group();
    hip.position.set(s * 0.34, -0.04, def.z);
    hip.rotation.y = def.yaw;

    const hipJoint = shadowMesh(
      new THREE.Mesh(geo('sp_hip_joint', () => new THREE.SphereGeometry(0.085, 8, 6)), m.frame)
    );
    hip.add(hipJoint);

    // Tapered hydraulic femur angled outward and upward
    const femurLen = 0.54;
    const femur = shadowMesh(
      new THREE.Mesh(geo('sp_femur_v2', () => new THREE.CylinderGeometry(0.048, 0.066, femurLen, 7)), m.frame)
    );
    femur.position.set(s * femurLen * 0.42, 0.18, 0);
    femur.rotation.z = s * (-Math.PI / 2 + 0.68);
    hip.add(femur);

    const knee = new THREE.Group();
    knee.position.set(s * 0.44, 0.34, 0);
    hip.add(knee);

    const kneeCap = shadowMesh(
      new THREE.Mesh(geo('sp_knee_cap_v2', () => new THREE.SphereGeometry(0.105, 10, 8)), m.carapace)
    );
    knee.add(kneeCap);

    // Tibia angled sharply downward toward ground (y = 0)
    const tibia = shadowMesh(
      new THREE.Mesh(geo('sp_tibia', () => new THREE.ConeGeometry(0.075, 0.98, 6)), m.carapaceDark)
    );
    tibia.position.set(s * 0.14, -0.49, 0);
    tibia.rotation.z = s * 0.24 + Math.PI;
    knee.add(tibia);

    const claw = new THREE.Mesh(
      geo('sp_claw', () => new THREE.ConeGeometry(0.042, 0.16, 5)),
      m.frame
    );
    claw.position.set(s * 0.24, -0.94, 0);
    claw.rotation.z = Math.PI + s * 0.12;
    knee.add(claw);

    chassis.add(hip);
    legs.push({
      hip,
      knee,
      baseYaw: def.yaw,
      baseHipRoll: 0,
      phase: def.phase
    });
  }

  let activeMode: 'run' | 'mount' | 'idle' = 'run';
  let gaitClock = Math.random() * Math.PI * 2;
  const mixer = new THREE.AnimationMixer(modelWrapper);

  return {
    root,
    modelWrapper,
    mixer,
    setMode(mode: 'run' | 'mount' | 'idle') {
      activeMode = mode;
    },
    setWeapon() {
      // Spider-droids don't swap infantry guns
    },
    update(dt: number) {
      gaitClock += dt * (activeMode === 'run' ? 13.5 : 3.2);
      if (activeMode === 'run') {
        chassis.position.y = 0.68 + Math.abs(Math.sin(gaitClock * 2)) * 0.065;
        chassis.rotation.x = 0.08 + Math.sin(gaitClock * 2) * 0.03;
        chassis.rotation.z = Math.sin(gaitClock) * 0.055;
        for (let i = 0; i < legs.length; i++) {
          const leg = legs[i];
          const p = gaitClock + leg.phase;
          const side = i % 2 === 0 ? -1 : 1;
          const swing = Math.sin(p) * 0.22;
          const lift = Math.max(0, Math.cos(p)) * 0.24;
          leg.hip.rotation.y = leg.baseYaw + swing * side * 0.65;
          leg.hip.rotation.z = side * (leg.baseHipRoll + lift);
          leg.knee.rotation.z = side * -lift * 0.65;
        }
      } else {
        chassis.position.y = 0.66 + Math.sin(gaitClock) * 0.035;
        chassis.rotation.x = 0.04;
        chassis.rotation.z = 0;
        for (const leg of legs) {
          leg.hip.rotation.y = leg.baseYaw;
          leg.hip.rotation.z = leg.baseHipRoll;
          leg.knee.rotation.z = 0;
        }
      }
    }
  };
}

// ---------------------------------------------------------------------------
// 3. Heavy Humanoid Assault Mech (matches Panel 2)
// ---------------------------------------------------------------------------
interface MechMats {
  armor: THREE.MeshStandardMaterial;
  armorLight: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  glowCore: THREE.MeshBasicMaterial;
  thruster: THREE.MeshBasicMaterial;
}

const mechMatsCache = new Map<PlanetId, MechMats>();

function getMechMats(planetId: PlanetId): MechMats {
  const cached = mechMatsCache.get(planetId);
  if (cached) return cached;
  const pal = PLANET_ENEMY_PALETTES[planetId];
  const isValkar = planetId === 'valkar';
  const armorTex = getSciFiArmorTextures();
  const frameTex = getTechFrameTextures();
  const mats: MechMats = {
    armor: new THREE.MeshStandardMaterial({
      color: isValkar ? 0x4a5364 : pal.bossMain2,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.048,
      roughnessMap: armorTex.roughnessMap,
      roughness: 0.4,
      metalness: 0.68
    }),
    armorLight: new THREE.MeshStandardMaterial({
      color: isValkar ? 0x69768a : pal.bossGrey,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.048,
      roughnessMap: armorTex.roughnessMap,
      roughness: 0.36,
      metalness: 0.72
    }),
    frame: new THREE.MeshStandardMaterial({
      color: isValkar ? 0x222833 : pal.bossDark,
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.036,
      roughnessMap: frameTex.roughnessMap,
      roughness: 0.48,
      metalness: 0.78
    }),
    glow: new THREE.MeshStandardMaterial({
      color: pal.eye,
      emissive: pal.eyeEmissive,
      emissiveIntensity: 2.0,
      roughness: 0.12
    }),
    glowCore: new THREE.MeshBasicMaterial({ color: isValkar ? 0xff4545 : pal.eye }),
    thruster: new THREE.MeshBasicMaterial({ color: isValkar ? 0xff6b22 : pal.bossEdge })
  };
  mechMatsCache.set(planetId, mats);
  return mats;
}

/**
 * Towering ~4.15m Heavy Humanoid Assault Mech facing local -Z.
 * Exact height & origin match to boss.glb so bossController attachments & siege/TD scales fit seamlessly.
 */
export function createComicHeavyMechRig(planetId: PlanetId): AnimatedRig {
  const m = getMechMats(planetId);
  const root = new THREE.Group();
  const modelWrapper = new THREE.Group();
  root.add(modelWrapper);

  // Pelvis / Hips root (y = 1.95) — sculpted armored hip skirt
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 1.95, 0);
  modelWrapper.add(pelvis);

  const pelvisBlock = shadowMesh(
    new THREE.Mesh(
      geo('mech_pelvis_v2', () =>
        beveledPlate(
          [
            [-0.56, -0.22],
            [0.56, -0.22],
            [0.64, 0.22],
            [-0.64, 0.22]
          ],
          0.66,
          0.07,
          0.07
        )
      ),
      m.armor
    )
  );
  pelvis.add(pelvisBlock);

  const crotchGuard = shadowMesh(
    new THREE.Mesh(
      geo('mech_crotch_v2', () =>
        beveledPlate(
          [
            [-0.18, -0.32],
            [0.18, -0.32],
            [0.27, 0.2],
            [-0.27, 0.2]
          ],
          0.32,
          0.055,
          0.055
        )
      ),
      m.armorLight
    )
  );
  crotchGuard.position.set(0, -0.06, -0.32);
  pelvis.add(crotchGuard);

  // Upper hip side skirts
  for (const sx of [-1, 1]) {
    const skirt = shadowMesh(
      new THREE.Mesh(
        geo('mech_skirt_v2', () =>
          beveledPlate(
            [
              [-0.14, -0.28],
              [0.14, -0.28],
              [0.18, 0.16],
              [-0.18, 0.16]
            ],
            0.52,
            0.04,
            0.04
          )
        ),
        m.armorLight
      )
    );
    skirt.position.set(sx * 0.68, -0.04, 0);
    skirt.rotation.z = sx * 0.2;
    pelvis.add(skirt);
  }

  // Upper torso pivot attached above waist
  const torso = new THREE.Group();
  torso.position.set(0, 0.25, 0);
  pelvis.add(torso);

  // Ribbed charcoal hydraulic abdomen (dual piston waist)
  const waist = shadowMesh(
    new THREE.Mesh(geo('mech_waist_v2', () => new THREE.CylinderGeometry(0.56, 0.44, 0.56, 10)), m.frame)
  );
  waist.scale.set(1.18, 1.0, 0.92);
  waist.position.y = 0.24;
  torso.add(waist);

  for (const ry of [0.16, 0.34]) {
    const rib = shadowMesh(
      new THREE.Mesh(geo('mech_waist_rib', () => new THREE.CylinderGeometry(0.58, 0.58, 0.08, 10)), m.armor)
    );
    rib.scale.set(1.14, 1.0, 0.88);
    rib.position.y = ry;
    torso.add(rib);
  }

  // Sculpted V-tapered beveled armored chest (matches Panel 2)
  const chest = shadowMesh(
    new THREE.Mesh(
      geo('mech_chest_v2', () =>
        beveledPlate(
          [
            [-0.64, -0.52],
            [0.64, -0.52],
            [1.04, 0.2],
            [0.86, 0.58],
            [-0.86, 0.58],
            [-1.04, 0.2]
          ],
          0.96,
          0.09,
          0.09
        )
      ),
      m.armor
    )
  );
  chest.position.set(0, 0.94, 0);
  torso.add(chest);

  // Sculpted raised pectoral breastplate
  const chestBevel = shadowMesh(
    new THREE.Mesh(
      geo('mech_chest_bevel_v2', () =>
        beveledPlate(
          [
            [-0.5, -0.26],
            [0.5, -0.26],
            [0.84, 0.14],
            [0.7, 0.38],
            [-0.7, 0.38],
            [-0.84, 0.14]
          ],
          0.26,
          0.065,
          0.065
        )
      ),
      m.armorLight
    )
  );
  chestBevel.position.set(0, 1.02, -0.5);
  chestBevel.rotation.x = 0.14;
  torso.add(chestBevel);

  // Glowing hexagonal central chest reactor core
  const reactorRing = shadowMesh(
    new THREE.Mesh(geo('mech_reactor_ring', () => new THREE.CylinderGeometry(0.27, 0.31, 0.16, 6)), m.frame)
  );
  reactorRing.rotation.x = Math.PI / 2;
  reactorRing.position.set(0, 0.96, -0.68);
  torso.add(reactorRing);

  const reactorCore = new THREE.Mesh(
    geo('mech_reactor_core', () => new THREE.CylinderGeometry(0.18, 0.18, 0.19, 6)),
    m.glowCore
  );
  reactorCore.rotation.x = Math.PI / 2;
  reactorCore.position.set(0, 0.96, -0.7);
  torso.add(reactorCore);

  // Two angled glowing chest intake slits (recessed into sculpted pecs)
  for (const sx of [-1, 1]) {
    const slitHousing = shadowMesh(
      new THREE.Mesh(geo('mech_slit_housing', () => new THREE.BoxGeometry(0.46, 0.14, 0.08)), m.frame)
    );
    slitHousing.position.set(sx * 0.52, 1.1, -0.67);
    slitHousing.rotation.z = sx * -0.28;
    const slit = new THREE.Mesh(
      geo('mech_chest_slit', () => new THREE.BoxGeometry(0.38, 0.072, 0.06)),
      m.glow
    );
    slit.position.set(sx * 0.52, 1.1, -0.71);
    slit.rotation.z = sx * -0.28;
    torso.add(slitHousing, slit);
  }

  // Heavy curved neck gorget collar
  const gorget = shadowMesh(
    new THREE.Mesh(geo('mech_gorget_v2', () => new THREE.CylinderGeometry(0.48, 0.62, 0.24, 10)), m.armorLight)
  );
  gorget.scale.set(1.18, 1.0, 0.95);
  gorget.position.set(0, 1.56, 0);
  torso.add(gorget);

  // Twin rear jet-thruster pods (beveled armored housings)
  for (const sx of [-1, 1]) {
    const pod = shadowMesh(
      new THREE.Mesh(
        geo('mech_thruster_pod_v2', () =>
          beveledPlate(
            [
              [-0.18, -0.44],
              [0.18, -0.44],
              [0.24, 0.3],
              [0.12, 0.48],
              [-0.12, 0.48],
              [-0.24, 0.3]
            ],
            0.38,
            0.05,
            0.05
          )
        ),
        m.armorLight
      )
    );
    pod.position.set(sx * 0.48, 1.04, 0.68);
    const nozzle = shadowMesh(
      new THREE.Mesh(geo('mech_nozzle', () => new THREE.CylinderGeometry(0.16, 0.22, 0.28, 8)), m.frame)
    );
    nozzle.position.set(sx * 0.48, 0.48, 0.72);
    nozzle.rotation.x = 0.24;
    const flame = new THREE.Mesh(
      geo('mech_flame', () => new THREE.ConeGeometry(0.13, 0.36, 7)),
      m.thruster
    );
    flame.position.set(sx * 0.48, 0.24, 0.78);
    flame.rotation.x = Math.PI + 0.24;
    torso.add(pod, nozzle, flame);
  }

  // Sculpted Armored Mech Helm + Glowing V-Visor + Twin Swept Horn-Antennae
  const head = new THREE.Group();
  head.position.set(0, 1.74, -0.04);
  torso.add(head);

  const helmDome = shadowMesh(
    new THREE.Mesh(geo('mech_helm_v2', () => new THREE.SphereGeometry(0.35, 14, 10)), m.armorLight)
  );
  helmDome.scale.set(0.95, 0.88, 1.08);
  helmDome.position.y = 0.16;
  head.add(helmDome);

  const helmCrest = shadowMesh(
    new THREE.Mesh(geo('mech_helm_crest', () => new THREE.BoxGeometry(0.15, 0.12, 0.56)), m.armor)
  );
  helmCrest.position.set(0, 0.42, 0.02);
  head.add(helmCrest);

  const helmBrow = shadowMesh(
    new THREE.Mesh(
      geo('mech_brow_v2', () =>
        beveledPlate(
          [
            [-0.32, -0.06],
            [0.32, -0.06],
            [0.24, 0.1],
            [-0.24, 0.1]
          ],
          0.22,
          0.03,
          0.03
        )
      ),
      m.armor
    )
  );
  helmBrow.position.set(0, 0.26, -0.26);
  head.add(helmBrow);

  const faceBlack = new THREE.Mesh(
    geo('mech_face_v2', () => new THREE.BoxGeometry(0.46, 0.24, 0.14)),
    m.frame
  );
  faceBlack.position.set(0, 0.08, -0.28);
  head.add(faceBlack);

  for (const sx of [-1, 1]) {
    const eyeSlit = new THREE.Mesh(
      geo('mech_visor_half', () => new THREE.BoxGeometry(0.21, 0.072, 0.06)),
      m.glowCore
    );
    eyeSlit.position.set(sx * 0.1, 0.14, -0.35);
    eyeSlit.rotation.z = sx * 0.24;
    head.add(eyeSlit);

    const horn = shadowMesh(
      new THREE.Mesh(geo('mech_horn_v2', () => new THREE.ConeGeometry(0.052, 0.42, 5)), m.armorLight)
    );
    horn.position.set(sx * 0.3, 0.44, 0.1);
    horn.rotation.x = -0.38;
    horn.rotation.z = sx * -0.18;
    head.add(horn);
  }

  // Massive Curved Layered Shoulder Pauldrons with Glowing Inset Lights (matches Panel 2)
  for (const sx of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(sx * 1.18, 1.24, 0);
    pGroup.rotation.z = sx * -0.28;

    const pMain = shadowMesh(
      new THREE.Mesh(
        geo('mech_pauldron_v2', () => new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)),
        m.armorLight
      )
    );
    pMain.scale.set(1.06, 0.96, 1.18);
    pMain.position.y = -0.06;

    const pTrim = shadowMesh(
      new THREE.Mesh(geo('mech_pauldron_trim_v2', () => new THREE.CylinderGeometry(0.58, 0.62, 0.16, 12)), m.armor)
    );
    pTrim.scale.set(1.04, 1.0, 1.14);
    pTrim.position.y = -0.16;

    const pCap = shadowMesh(
      new THREE.Mesh(
        geo('mech_pauldron_cap_v2', () => new THREE.BoxGeometry(0.52, 0.16, 0.72)),
        m.armor
      )
    );
    pCap.position.y = 0.42;

    const pLight = new THREE.Mesh(
      geo('mech_pauldron_light_v2', () => new THREE.BoxGeometry(0.14, 0.12, 0.3)),
      m.glowCore
    );
    pLight.position.set(sx * 0.42, 0.12, -0.32);
    pGroup.add(pMain, pTrim, pCap, pLight);
    torso.add(pGroup);
  }

  // Right Arm (mech's right = -X facing -Z): Cylindrical Armored Joints + Twin Forearm Plasma Cannon
  const cannonArm = new THREE.Group();
  cannonArm.position.set(-1.24, 0.96, 0);
  torso.add(cannonArm);

  const rUpper = shadowMesh(
    new THREE.Mesh(geo('mech_upper_arm_v2', () => new THREE.CylinderGeometry(0.24, 0.2, 0.78, 10)), m.armor)
  );
  rUpper.position.set(-0.08, -0.36, 0);
  cannonArm.add(rUpper);

  const rElbow = shadowMesh(
    new THREE.Mesh(geo('mech_elbow_v2', () => new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10)), m.frame)
  );
  rElbow.rotation.z = Math.PI / 2;
  rElbow.position.set(-0.08, -0.78, 0);
  cannonArm.add(rElbow);

  const cannonPod = new THREE.Group();
  cannonPod.position.set(-0.1, -0.82, -0.58);
  const cHousing = shadowMesh(
    new THREE.Mesh(
      geo('mech_cannon_body_v2', () =>
        beveledPlate(
          [
            [-0.22, -0.18],
            [0.22, -0.18],
            [0.26, 0.14],
            [0.18, 0.22],
            [-0.18, 0.22],
            [-0.26, 0.14]
          ],
          1.22,
          0.045,
          0.045
        )
      ),
      m.armorLight
    )
  );
  cannonPod.add(cHousing);
  for (const bx of [-0.11, 0.11]) {
    const barrel = shadowMesh(
      new THREE.Mesh(geo('mech_barrel', () => new THREE.CylinderGeometry(0.08, 0.095, 0.88, 10)), m.frame)
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, -0.02, -0.92);
    const muzzle = new THREE.Mesh(
      geo('mech_muzzle', () => new THREE.SphereGeometry(0.085, 8, 6)),
      m.glowCore
    );
    muzzle.position.set(bx, -0.02, -1.38);
    cannonPod.add(barrel, muzzle);
  }
  cannonArm.add(cannonPod);

  // Left Arm (mech's left = +X facing -Z): Heavy Sculpted Gauntlet & Clenched Power-Fist
  const fistArm = new THREE.Group();
  fistArm.position.set(1.24, 0.96, 0);
  torso.add(fistArm);

  const lUpper = shadowMesh(
    new THREE.Mesh(geo('mech_upper_arm_v2', () => new THREE.CylinderGeometry(0.24, 0.2, 0.78, 10)), m.armor)
  );
  lUpper.position.set(0.08, -0.36, 0);
  const lElbow = shadowMesh(
    new THREE.Mesh(geo('mech_elbow_v2', () => new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10)), m.frame)
  );
  lElbow.rotation.z = Math.PI / 2;
  lElbow.position.set(0.08, -0.78, 0);
  const lForearm = shadowMesh(
    new THREE.Mesh(geo('mech_forearm_v2', () => new THREE.CylinderGeometry(0.28, 0.22, 0.78, 8)), m.armorLight)
  );
  lForearm.position.set(0.1, -1.16, -0.2);
  lForearm.rotation.x = 0.38;
  const fist = shadowMesh(
    new THREE.Mesh(geo('mech_fist_v2', () => new THREE.DodecahedronGeometry(0.26, 0)), m.frame)
  );
  fist.scale.set(1.0, 0.88, 1.05);
  fist.position.set(0.1, -1.5, -0.44);
  fistArm.add(lUpper, lElbow, lForearm, fist);

  // Heavy Sculpted Mech Legs (grounded cleanly at y = 0)
  const makeLeg = (sx: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.56, -0.1, 0);

    const hipDrum = shadowMesh(
      new THREE.Mesh(geo('mech_hip_drum', () => new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10)), m.frame)
    );
    hipDrum.rotation.z = Math.PI / 2;
    hip.add(hipDrum);

    const thigh = shadowMesh(
      new THREE.Mesh(geo('mech_thigh_v2', () => new THREE.CylinderGeometry(0.32, 0.26, 0.94, 8)), m.armor)
    );
    thigh.scale.set(1.0, 1.0, 1.15);
    thigh.position.set(0, -0.46, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.92, 0);
    hip.add(knee);

    const kneeDrum = shadowMesh(
      new THREE.Mesh(geo('mech_knee_drum', () => new THREE.CylinderGeometry(0.21, 0.21, 0.48, 10)), m.frame)
    );
    kneeDrum.rotation.z = Math.PI / 2;
    knee.add(kneeDrum);

    const kneeCap = shadowMesh(
      new THREE.Mesh(
        geo('mech_knee_v2', () =>
          beveledPlate(
            [
              [-0.22, -0.18],
              [0.22, -0.18],
              [0.26, 0.14],
              [0.14, 0.26],
              [-0.14, 0.26],
              [-0.26, 0.14]
            ],
            0.22,
            0.04,
            0.04
          )
        ),
        m.armorLight
      )
    );
    kneeCap.position.set(0, 0.04, -0.26);
    knee.add(kneeCap);

    const greave = shadowMesh(
      new THREE.Mesh(geo('mech_greave_v2', () => new THREE.CylinderGeometry(0.28, 0.36, 0.86, 8)), m.armorLight)
    );
    greave.scale.set(1.02, 1.0, 1.14);
    greave.position.set(0, -0.42, 0.04);
    knee.add(greave);

    const boot = shadowMesh(
      new THREE.Mesh(
        geo('mech_boot_v2', () =>
          beveledPlate(
            [
              [-0.3, -0.11],
              [0.3, -0.11],
              [0.24, 0.11],
              [-0.24, 0.11]
            ],
            0.9,
            0.04,
            0.04
          )
        ),
        m.frame
      )
    );
    boot.position.set(0, -0.81, -0.16);
    knee.add(boot);

    pelvis.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // Preserve planet-distinct boss ornaments (ice spires, magma stacks, rotating cyber halo)
  let bossHalo: THREE.Mesh | null = null;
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
      spire.userData.disposableBossProp = true;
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
      stack.userData.disposableBossProp = true;
      stack.position.set(sx * 1.1, 3.7, 0.35);
      stack.rotation.z = sx * -0.22;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), coreMat);
      glow.userData.disposableBossProp = true;
      glow.position.set(sx * 1.22, 4.2, 0.35);
      modelWrapper.add(stack, glow);
    }
  } else if (planetId === 'nexo') {
    bossHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 })
    );
    bossHalo.userData.disposableBossProp = true;
    bossHalo.position.set(0, 2.75, 0.55);
    modelWrapper.add(bossHalo);
  }

  let activeMode: 'run' | 'mount' | 'idle' = 'run';
  let walkClock = Math.random() * Math.PI * 2;
  const mixer = new THREE.AnimationMixer(modelWrapper);

  return {
    root,
    modelWrapper,
    mixer,
    setMode(mode: 'run' | 'mount' | 'idle') {
      activeMode = mode;
    },
    setWeapon() {
      // Heavy Mechs use integrated twin plasma cannon
    },
    update(dt: number) {
      walkClock += dt * (activeMode === 'run' ? 5.2 : 2.1);
      if (bossHalo) {
        bossHalo.rotation.z += dt * 1.8;
      }
      if (activeMode === 'run') {
        const s = Math.sin(walkClock);
        const s2 = Math.abs(Math.sin(walkClock));
        leftLeg.hip.rotation.x = s * 0.34;
        leftLeg.knee.rotation.x = -Math.max(0, -Math.cos(walkClock)) * 0.38;
        rightLeg.hip.rotation.x = -s * 0.34;
        rightLeg.knee.rotation.x = -Math.max(0, Math.cos(walkClock)) * 0.38;
        pelvis.position.y = 1.95 + s2 * 0.085;
        torso.rotation.y = -s * 0.075;
        torso.rotation.x = 0.05;
        fistArm.rotation.x = s * 0.22;
        cannonArm.rotation.x = Math.sin(walkClock * 2) * 0.035;
      } else {
        leftLeg.hip.rotation.x = 0;
        leftLeg.knee.rotation.x = 0;
        rightLeg.hip.rotation.x = 0;
        rightLeg.knee.rotation.x = 0;
        pelvis.position.y = 1.95 + Math.sin(walkClock) * 0.04;
        torso.rotation.y = Math.sin(walkClock * 0.5) * 0.04;
        torso.rotation.x = 0.02;
        fistArm.rotation.x = Math.sin(walkClock) * 0.05;
        cannonArm.rotation.x = Math.sin(walkClock) * 0.03;
      }
      // Subtle reactor pulse
      reactorCore.scale.setScalar(0.95 + Math.sin(walkClock * 2.2) * 0.08);
    }
  };
}
