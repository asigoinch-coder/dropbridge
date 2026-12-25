import * as THREE from 'three';
import {
  getLowerLevelZonesProgress,
  getZoneConqueredTerritoriesCount,
  isDistrictUnlocked,
  isPlanetConquered,
  isTerritoryConquered,
  isZoneConquered,
  isZoneUnlocked,
  ZONE_TIER_STYLES,
  type PlanetDef,
  type PlanetId,
  type RegionDef
} from './campaign';

function uvToUnitVec(u: number, v: number): THREE.Vector3 {
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const sinT = Math.sin(theta);
  return new THREE.Vector3(
    -Math.cos(phi) * sinT,
    Math.cos(theta),
    Math.sin(phi) * sinT
  );
}

function latLonToUnitVec(lat: number, lon: number): THREE.Vector3 {
  const u = (lon + 180) / 360;
  const v = (90 - lat) / 180;
  return uvToUnitVec(u, v);
}

// Fast seamless 3D value noise on unit sphere coordinates (zero UV seam artifacts)
function hash3(x: number, y: number, z: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 1597334677);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  return lerp(lerp(nx00, nx10, fy), lerp(nx01, nx11, fy), fz);
}

function fbm3(x: number, y: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / norm;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}

interface PlanetSurfaceMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
}

function createRealisticPlanetTextures(planet: PlanetDef): PlanetSurfaceMaps {
  const w = 512;
  const h = 256;
  const seed = planet.order * 1013 + 17;

  const diffCan = document.createElement('canvas');
  diffCan.width = w;
  diffCan.height = h;
  const dCtx = diffCan.getContext('2d')!;
  const dImg = dCtx.createImageData(w, h);

  const bumpCan = document.createElement('canvas');
  bumpCan.width = w;
  bumpCan.height = h;
  const bCtx = bumpCan.getContext('2d')!;
  const bImg = bCtx.createImageData(w, h);

  const roughCan = document.createElement('canvas');
  roughCan.width = w;
  roughCan.height = h;
  const rCtx = roughCan.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  const emCan = document.createElement('canvas');
  emCan.width = w;
  emCan.height = h;
  const eCtx = emCan.getContext('2d')!;
  const eImg = eCtx.createImageData(w, h);

  const cloudCan = document.createElement('canvas');
  cloudCan.width = w;
  cloudCan.height = h;
  const cCtx = cloudCan.getContext('2d')!;
  const cImg = cCtx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const uy = Math.cos(theta);
    const absLat = Math.abs(uy);

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const phi = u * Math.PI * 2;
      const ux = -Math.cos(phi) * sinT;
      const uz = Math.sin(phi) * sinT;

      const elev = fbm3(ux * 2.4, uy * 2.4, uz * 2.4, seed, 5);
      const detail = fbm3(ux * 7.5, uy * 7.5, uz * 7.5, seed + 503, 3);
      const ridge = 1 - Math.abs(fbm3(ux * 4.2, uy * 4.2, uz * 4.2, seed + 809, 3) * 2 - 1);

      let rgb: [number, number, number] = [128, 128, 128];
      let bumpVal = Math.round(elev * 255);
      let roughVal = 215;
      let emRgb: [number, number, number] = [0, 0, 0];

      if (planet.id === 'valkar') {
        // Realistic arid terraformed desert planet (deep canyons, mesas, dust seas, polar frost)
        if (absLat > 0.87 - elev * 0.08) {
          rgb = mixRgb([214, 206, 194], [242, 238, 232], detail);
          roughVal = 175;
        } else if (elev < 0.41) {
          // Dark basaltic ancient sea beds / deep canyons
          rgb = mixRgb([56, 44, 38], [108, 72, 48], elev / 0.41);
          roughVal = 155;
          bumpVal = Math.round(elev * 140);
        } else if (elev < 0.63) {
          // Sunlit dune seas & ochre plains
          rgb = mixRgb([168, 114, 72], [218, 166, 112], (elev - 0.41) / 0.22);
          roughVal = 225;
          bumpVal = Math.round(110 + detail * 75);
        } else {
          // Rocky mountain ridges & plateaus
          rgb = mixRgb([138, 86, 56], [194, 152, 116], ridge * 0.7 + detail * 0.3);
          roughVal = 235;
          bumpVal = Math.round(165 + ridge * 90);
        }
      } else if (planet.id === 'kryos') {
        // Glacial ocean world with deep specular seas & fractured ice continents
        if (elev < 0.47 && absLat < 0.82) {
          rgb = mixRgb([12, 36, 74], [28, 84, 138], elev / 0.47);
          roughVal = 52; // Crisp oceanic sun specular highlight
          bumpVal = 40;
        } else {
          const iceT = Math.min(1, (elev - 0.45) * 2.2 + detail * 0.25);
          rgb = mixRgb([145, 202, 238], [240, 248, 255], iceT);
          roughVal = 135;
          bumpVal = Math.round(135 + ridge * 115);
        }
      } else if (planet.id === 'pyros') {
        // Volcanic obsidian crust with glowing magma fissures
        const crack = Math.abs(fbm3(ux * 5.2, uy * 5.2, uz * 5.2, seed + 211, 4) - 0.5) * 2;
        if (crack < 0.085 && elev < 0.58) {
          const heat = 1 - crack / 0.085;
          rgb = mixRgb([180, 42, 12], [255, 210, 80], heat);
          emRgb = mixRgb([160, 30, 5], [255, 165, 30], heat);
          roughVal = 90;
          bumpVal = 45;
        } else {
          rgb = mixRgb([34, 28, 30], [92, 62, 48], elev * 0.75 + ridge * 0.25);
          roughVal = 220;
          bumpVal = Math.round(120 + ridge * 130);
        }
      } else {
        // Nexo Zero: Cybernetic titanium world with glowing orbital city grids
        const grid =
          Math.abs(((ux * 18) % 1) - 0.5) < 0.04 || Math.abs(((uz * 18) % 1) - 0.5) < 0.04;
        if (elev > 0.54 && detail > 0.52 && grid) {
          rgb = [130, 180, 255];
          emRgb = detail > 0.62 ? [168, 85, 247] : [56, 189, 248];
          roughVal = 110;
        } else {
          rgb = mixRgb([18, 24, 42], [58, 72, 108], elev * 0.8 + ridge * 0.2);
          roughVal = 125;
        }
        bumpVal = Math.round(90 + ridge * 140);
      }

      // Soft atmospheric cloud wisps
      const cloudN = fbm3(ux * 3.1 + 1.2, uy * 3.6, uz * 3.1 - 0.7, seed + 991, 4);
      const cloudAlpha = Math.max(0, Math.min(255, Math.round((cloudN - 0.53) * 580)));

      const i4 = (py * w + px) * 4;
      dImg.data[i4] = rgb[0];
      dImg.data[i4 + 1] = rgb[1];
      dImg.data[i4 + 2] = rgb[2];
      dImg.data[i4 + 3] = 255;

      bImg.data[i4] = bumpVal;
      bImg.data[i4 + 1] = bumpVal;
      bImg.data[i4 + 2] = bumpVal;
      bImg.data[i4 + 3] = 255;

      rImg.data[i4] = roughVal;
      rImg.data[i4 + 1] = roughVal;
      rImg.data[i4 + 2] = roughVal;
      rImg.data[i4 + 3] = 255;

      eImg.data[i4] = emRgb[0];
      eImg.data[i4 + 1] = emRgb[1];
      eImg.data[i4 + 2] = emRgb[2];
      eImg.data[i4 + 3] = 255;

      cImg.data[i4] = planet.id === 'pyros' ? 235 : 250;
      cImg.data[i4 + 1] = planet.id === 'pyros' ? 185 : 252;
      cImg.data[i4 + 2] = planet.id === 'pyros' ? 155 : 255;
      cImg.data[i4 + 3] = Math.round(cloudAlpha * (planet.id === 'nexo' ? 0.35 : 0.72));
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCan);
  bumpMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCan);
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCan);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;

  const cloudMap = new THREE.CanvasTexture(cloudCan);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap, emissiveMap, cloudMap };
}

function paintJustCauseTerritoryOverlay(
  canvas: HTMLCanvasElement,
  planet: PlanetDef,
  conqueredCities: string[],
  selectedRegionIndex: number,
  defendedZones: string[],
  underAttackZoneId: string | null
): Uint8Array {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const regions = planet.regions;
  const centers = regions.map((r) => latLonToUnitVec(r.lat, r.lon));
  const regionStates = regions.map((r, idx) => ({
    level: r.level,
    conquered: isZoneConquered(r, conqueredCities),
    defended: defendedZones.includes(r.id),
    underAttack: underAttackZoneId === r.id,
    unlocked: isZoneUnlocked(planet, idx, conqueredCities),
    partial: getZoneConqueredTerritoriesCount(r, conqueredCities) > 0,
    selected: idx === selectedRegionIndex
  }));

  const owner = new Uint8Array(w * h);
  const borderMask = new Uint8Array(w * h);
  const seed = planet.order * 331 + 9;

  // Organic province boundaries (perturbed spherical Voronoi preserving exact adjacency)
  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const uy = Math.cos(theta);

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const phi = u * Math.PI * 2;
      const ux = -Math.cos(phi) * sinT;
      const uz = Math.sin(phi) * sinT;

      let bestIdx = 0;
      let bestScore = -9;
      let secondScore = -9;

      for (let r = 0; r < centers.length; r++) {
        const wobble = (fbm3(ux * 4.4 + r * 2.1, uy * 4.4, uz * 4.4, seed + r * 57, 3) - 0.5) * 0.085;
        const score = ux * centers[r].x + uy * centers[r].y + uz * centers[r].z + wobble;
        if (score > bestScore) {
          secondScore = bestScore;
          bestScore = score;
          bestIdx = r;
        } else if (score > secondScore) {
          secondScore = score;
        }
      }

      const idx = py * w + px;
      owner[idx] = bestIdx;
      if (bestScore - secondScore < 0.025) {
        borderMask[idx] = 1;
      }
    }
  }

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = py * w + px;
      const o = i * 4;
      const rIdx = owner[i];
      const st = regionStates[rIdx];

      if (borderMask[i]) {
        const tier = ZONE_TIER_STYLES[st.level];
        if (st.underAttack) {
          data[o] = 251;
          data[o + 1] = 191;
          data[o + 2] = 36;
          data[o + 3] = 255;
        } else if (st.conquered) {
          data[o] = 96;
          data[o + 1] = 215;
          data[o + 2] = 255;
          data[o + 3] = st.selected ? 255 : 225;
        } else if (!st.unlocked) {
          data[o] = st.level === 5 ? 160 : 100;
          data[o + 1] = st.level === 5 ? 128 : 116;
          data[o + 2] = st.level === 5 ? 64 : 139;
          data[o + 3] = 185;
        } else if (st.selected) {
          data[o] = 255;
          data[o + 1] = 225;
          data[o + 2] = 115;
          data[o + 3] = 255;
        } else {
          data[o] = tier.borderRgb[0];
          data[o + 1] = tier.borderRgb[1];
          data[o + 2] = tier.borderRgb[2];
          data[o + 3] = st.partial ? 245 : 220;
        }
        continue;
      }

      const hatch = ((px + py) % (st.level >= 4 ? 7 : 10)) < 2;
      const tier = ZONE_TIER_STYLES[st.level];

      if (st.underAttack) {
        // Counter-attack warning amber tint
        data[o] = 245;
        data[o + 1] = 158;
        data[o + 2] = 11;
        data[o + 3] = hatch ? 132 : 84;
      } else if (st.conquered) {
        // Liberated Blue Province
        data[o] = 37;
        data[o + 1] = 115;
        data[o + 2] = 245;
        data[o + 3] = st.selected ? 108 : st.defended ? 82 : 70;
      } else if (!st.unlocked) {
        // Locked Sector tinted subtly darker for higher threat levels
        const shade = Math.max(18, 38 - st.level * 4);
        data[o] = shade + (st.level >= 4 ? 12 : 0);
        data[o + 1] = shade;
        data[o + 2] = shade + 14;
        data[o + 3] = hatch ? 148 : 112;
      } else {
        // Tiered hostile crimson shade (bright red Nv.1 -> deep crimson-obsidian Nv.5)
        data[o] = tier.fillRgb[0];
        data[o + 1] = tier.fillRgb[1];
        data[o + 2] = tier.fillRgb[2];
        const baseAlpha = 54 + st.level * 6;
        data[o + 3] = st.selected ? (hatch ? 132 : 90) : hatch ? baseAlpha + 36 : baseAlpha;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return owner;
}

interface TerritoryPin {
  territoryIndex: number;
  mesh: THREE.Mesh;
}

interface RegionBeacon {
  index: number;
  dir: THREE.Vector3;
  anchor: THREE.Group;
  hitSphere: THREE.Mesh;
  ringMesh: THREE.Mesh;
  pinMesh: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  territoryPins: TerritoryPin[];
}

export class PlanetGlobeView {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly planetGroup = new THREE.Group();
  private readonly planetSphere: THREE.Mesh;
  private readonly territorySphere: THREE.Mesh;
  private readonly cloudSphere: THREE.Mesh;
  private readonly atmosphereMesh: THREE.Mesh;
  private readonly orbitalRing: THREE.Mesh;
  private readonly beaconsGroup = new THREE.Group();

  private readonly territoryCanvas: HTMLCanvasElement;
  private readonly territoryTex: THREE.CanvasTexture;
  private readonly terrainMat: THREE.MeshStandardMaterial;
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly atmosphereMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;

  private beacons: RegionBeacon[] = [];
  private currentPlanet: PlanetDef | null = null;
  private territoryOwnerMap: Uint8Array | null = null;
  private lastTerritorySig = '';

  private yaw = 0.6;
  private pitch = 0.24;
  private targetYaw = 0.6;
  private targetPitch = 0.24;
  private cameraZ = 6.25;
  private targetCameraZ = 6.25;
  private zoomInProgress = false;
  private zoomTimer = 0;
  private zoomDoneCallback: (() => void) | null = null;

  private dragging = false;
  private dragMovedPx = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private visible = true;
  private rafId = 0;
  private animClock = 0;
  private lastTime = 0;
  private tempDir = new THREE.Vector3();
  private surfaceMapsCache = new Map<PlanetId, ReturnType<typeof createRealisticPlanetTextures>>();

  private readonly raycaster = new THREE.Raycaster();
  private readonly onSelectRegion: (regionIdx: number) => void;

  constructor(canvas: HTMLCanvasElement, onSelectRegion: (regionIdx: number) => void) {
    this.canvas = canvas;
    this.onSelectRegion = onSelectRegion;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(37, 1, 0.5, 80);
    this.camera.position.set(0, 0.12, 6.25);
    this.camera.lookAt(0, 0, 0);

    // Realistic orbital lighting (sunlight + subtle ambient + rim)
    this.scene.add(new THREE.AmbientLight(0x64748b, 0.55));
    const sun = new THREE.DirectionalLight(0xfff6e5, 2.6);
    sun.position.set(-5.5, 3.8, 5.5);
    this.scene.add(sun);
    const backRim = new THREE.DirectionalLight(0x38bdf8, 0.85);
    backRim.position.set(4.5, -2.5, -5.0);
    this.scene.add(backRim);

    // Deep space starfield
    const starCount = 560;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.085, transparent: true, opacity: 0.88 })
      )
    );

    // Realistic planet sphere with bump, roughness & emissive maps
    this.terrainMat = new THREE.MeshStandardMaterial({
      roughness: 0.85,
      metalness: 0.08,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.9
    });
    this.planetSphere = new THREE.Mesh(new THREE.SphereGeometry(1.78, 64, 48), this.terrainMat);
    this.planetGroup.add(this.planetSphere);

    // Just Cause 3-style territorial province overlay sphere
    this.territoryCanvas = document.createElement('canvas');
    this.territoryCanvas.width = 768;
    this.territoryCanvas.height = 384;
    this.territoryTex = new THREE.CanvasTexture(this.territoryCanvas);
    this.territoryTex.colorSpace = THREE.SRGBColorSpace;
    this.territoryTex.wrapS = THREE.RepeatWrapping;

    this.territorySphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.792, 64, 48),
      new THREE.MeshBasicMaterial({
        map: this.territoryTex,
        transparent: true,
        depthWrite: false
      })
    );
    this.planetGroup.add(this.territorySphere);

    // Drifting atmospheric cloud layer
    this.cloudMat = new THREE.MeshStandardMaterial({
      transparent: true,
      roughness: 0.95,
      depthWrite: false,
      opacity: 0.85
    });
    this.cloudSphere = new THREE.Mesh(new THREE.SphereGeometry(1.825, 48, 36), this.cloudMat);
    this.planetGroup.add(this.cloudSphere);

    // Soft glowing atmosphere halo
    this.atmosphereMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.atmosphereMesh = new THREE.Mesh(new THREE.SphereGeometry(1.98, 40, 28), this.atmosphereMat);
    this.planetGroup.add(this.atmosphereMesh);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22
    });
    this.orbitalRing = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.012, 8, 72), this.ringMat);
    this.orbitalRing.rotation.x = Math.PI / 2 - 0.26;
    this.orbitalRing.rotation.y = 0.2;
    this.planetGroup.add(this.orbitalRing);

    this.planetGroup.add(this.beaconsGroup);
    this.scene.add(this.planetGroup);

    this.bindInput();
    this.resize();
    this.lastTime = performance.now();
  }

  private bindInput(): void {
    const onDown = (e: PointerEvent) => {
      if (!this.visible) return;
      this.dragging = true;
      this.dragMovedPx = 0;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.canvas.setPointerCapture?.(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      if (!this.dragging || !this.visible) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.dragMovedPx += Math.hypot(dx, dy);

      this.targetYaw += dx * 0.0085;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.0065, -0.78, 0.78);
    };

    const onUp = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (this.dragMovedPx < 9 && this.visible) {
        this.handleCanvasClick(e.clientX, e.clientY);
      }
    };

    this.canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', () => this.resize());
  }

  private handleCanvasClick(clientX: number, clientY: number): void {
    if (!this.currentPlanet || this.zoomInProgress) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.raycaster.setFromCamera(ndc, this.camera);

    const hitTargets = this.beacons.map((b) => b.hitSphere);
    const beaconHits = this.raycaster.intersectObjects(hitTargets, false);
    if (beaconHits.length > 0) {
      const idx = beaconHits[0].object.userData.regionIndex as number;
      this.focusRegion(idx);
      this.onSelectRegion(idx);
      return;
    }

    // Raycast directly onto the province UV map so clicking any red/blue territory selects that exact region
    const sphereHits = this.raycaster.intersectObject(this.planetSphere, false);
    if (sphereHits.length > 0) {
      const hit = sphereHits[0];
      if (hit.uv && this.territoryOwnerMap) {
        const w = this.territoryCanvas.width;
        const h = this.territoryCanvas.height;
        const px = Math.min(w - 1, Math.max(0, Math.floor(hit.uv.x * w)));
        const py = Math.min(h - 1, Math.max(0, Math.floor((1 - hit.uv.y) * h)));
        const idx = this.territoryOwnerMap[py * w + px];
        this.focusRegion(idx);
        this.onSelectRegion(idx);
        return;
      }

      const localPt = this.planetGroup.worldToLocal(hit.point.clone()).normalize();
      let bestIdx = 0;
      let bestDot = -2;
      this.currentPlanet.regions.forEach((r, idx) => {
        const dir = latLonToUnitVec(r.lat, r.lon);
        const dot = localPt.dot(dir);
        if (dot > bestDot) {
          bestDot = dot;
          bestIdx = idx;
        }
      });
      this.focusRegion(bestIdx);
      this.onSelectRegion(bestIdx);
    }
  }

  public focusRegion(regionIdx: number): void {
    if (!this.currentPlanet) return;
    const region = this.currentPlanet.regions[regionIdx];
    if (!region) return;
    const dir = latLonToUnitVec(region.lat, region.lon);
    this.targetYaw = Math.atan2(-dir.x, dir.z);
    this.targetPitch = THREE.MathUtils.clamp(Math.asin(dir.y) * 0.65, -0.65, 0.65);
  }

  public zoomToRegion(regionIdx: number, onComplete: () => void): void {
    if (!this.visible) {
      onComplete();
      return;
    }
    this.dragging = false;
    this.focusRegion(regionIdx);
    this.zoomInProgress = true;
    this.zoomTimer = 0;
    this.targetCameraZ = 2.48;
    this.zoomDoneCallback = onComplete;
  }

  public pullBackFromZone(): void {
    this.zoomInProgress = false;
    this.zoomDoneCallback = null;
    this.cameraZ = 2.75;
    this.targetCameraZ = 6.25;
    this.camera.position.z = this.cameraZ;
  }

  public resetZoomInstant(): void {
    this.zoomInProgress = false;
    this.zoomDoneCallback = null;
    this.cameraZ = 6.25;
    this.targetCameraZ = 6.25;
    this.camera.position.z = 6.25;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : 380;
    const h = parent ? parent.clientHeight : 320;
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.resize();
      if (!this.rafId) {
        this.lastTime = performance.now();
        this.loop(this.lastTime);
      }
    } else {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      if (this.zoomInProgress) {
        this.resetZoomInstant();
      }
    }
  }

  private drawBeaconLabel(
    canvas: HTMLCanvasElement,
    region: RegionDef,
    conqueredTerritories: number,
    unlocked: boolean,
    selected: boolean,
    defended: boolean,
    underAttack: boolean,
    lowerProgress: { done: number; total: number },
    planetOwned: boolean
  ): void {
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const total = region.territories.length;
    const isDone = conqueredTerritories >= total;
    const tier = ZONE_TIER_STYLES[region.level];
    ctx.fillStyle = underAttack
      ? 'rgba(120, 53, 15, 0.96)'
      : isDone
        ? 'rgba(12, 74, 110, 0.94)'
        : !unlocked
          ? 'rgba(30, 41, 59, 0.88)'
          : selected
            ? 'rgba(15, 23, 42, 0.96)'
            : region.level >= 4
              ? 'rgba(48, 8, 22, 0.94)'
              : 'rgba(69, 10, 10, 0.9)';
    ctx.beginPath();
    ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 16);
    ctx.fill();

    ctx.lineWidth = selected || underAttack ? 4 : 2.5;
    ctx.strokeStyle = underAttack
      ? '#fbbf24'
      : isDone
        ? '#38bdf8'
        : !unlocked
          ? region.level === 5
            ? '#a16207'
            : '#64748b'
          : selected
            ? '#facc15'
            : tier.hex;
    ctx.stroke();

    ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = unlocked || isDone || underAttack ? '#ffffff' : '#94a3b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortName = region.name.split(' ')[0];
    const tag = underAttack
      ? `⚠️ ¡ATAQUE! ${shortName}`
      : isDone
        ? defended && region.level === 5 && planetOwned
          ? `👑 ${shortName} · TUYO`
          : `${defended ? '🛡️' : '✓'} ${shortName} ${tier.stars}`
        : !unlocked
          ? region.level === 5
            ? `👑 🔒 FINAL · ${lowerProgress.done}/${lowerProgress.total}`
            : `🔒 Nv.${region.level} ${tier.stars}`
          : region.level === 5
            ? `👑 FINAL · ${conqueredTerritories}/${total}`
            : region.isBaseOrigin
              ? `BASE Nv.1 · ${conqueredTerritories}/${total}`
              : `Nv.${region.level} ${tier.stars} · ${conqueredTerritories}/${total}`;
    ctx.fillText(tag, canvas.width / 2, canvas.height / 2 + 1);
  }

  private rebuildBeacons(planet: PlanetDef): void {
    for (const b of this.beacons) {
      b.labelTex.dispose();
    }
    this.beaconsGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
    this.beaconsGroup.clear();
    this.beacons = [];

    planet.regions.forEach((region, idx) => {
      const dir = latLonToUnitVec(region.lat, region.lon);
      const anchor = new THREE.Group();
      anchor.position.copy(dir.clone().multiplyScalar(1.805));
      anchor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.095, 0.015, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      ringMesh.rotation.x = Math.PI / 2;

      const pinMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.01, 0.19, 8),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      pinMesh.position.y = 0.095;

      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 240;
      labelCanvas.height = 52;
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      const labelSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false })
      );
      labelSprite.position.y = 0.27;
      labelSprite.scale.set(region.level === 5 ? 0.76 : 0.68, 0.165, 1);

      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitSphere.position.y = 0.12;
      hitSphere.userData.regionIndex = idx;

      // 3-5 Territory nodes clustered around this Zone center on the 3D globe
      const territoryPins: TerritoryPin[] = [];
      const tCount = region.territories.length;
      region.territories.forEach((_t, tIdx) => {
        const ang = (tIdx / tCount) * Math.PI * 2 + 0.4;
        const dLat = Math.sin(ang) * 7.5;
        const dLon = Math.cos(ang) * 9.5;
        const tDir = latLonToUnitVec(region.lat + dLat, region.lon + dLon);
        const dot = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.036, 0),
          new THREE.MeshBasicMaterial({ color: 0xff3b30 })
        );
        dot.position.copy(tDir.multiplyScalar(1.825));
        this.beaconsGroup.add(dot);
        territoryPins.push({ territoryIndex: tIdx, mesh: dot });
      });

      anchor.add(ringMesh, pinMesh, labelSprite, hitSphere);
      this.beaconsGroup.add(anchor);

      this.beacons.push({
        index: idx,
        dir,
        anchor,
        hitSphere,
        ringMesh,
        pinMesh,
        labelSprite,
        labelCanvas,
        labelTex,
        territoryPins
      });
    });
  }

  public syncState(
    planet: PlanetDef,
    selectedRegionIndex: number,
    conqueredCities: string[],
    defendedZones: string[] = [],
    underAttackZoneId: string | null = null
  ): void {
    const planetChanged = !this.currentPlanet || this.currentPlanet.id !== planet.id;
    if (planetChanged) {
      this.currentPlanet = planet;
      let maps = this.surfaceMapsCache.get(planet.id);
      if (!maps) {
        maps = createRealisticPlanetTextures(planet);
        this.surfaceMapsCache.set(planet.id, maps);
      }
      this.terrainMat.map = maps.map;
      this.terrainMat.bumpMap = maps.bumpMap;
      this.terrainMat.bumpScale = 0.065;
      this.terrainMat.roughnessMap = maps.roughnessMap;
      this.terrainMat.emissiveMap = maps.emissiveMap;
      this.terrainMat.needsUpdate = true;

      this.cloudMat.map = maps.cloudMap;
      this.cloudMat.needsUpdate = true;

      this.atmosphereMat.color.setHex(planet.biome.globeAtmosphere);
      this.ringMat.color.setHex(planet.biome.accentColor);
      this.rebuildBeacons(planet);
      this.focusRegion(selectedRegionIndex);
    }

    const sig = `${planet.id}:${selectedRegionIndex}:${conqueredCities.join(',')}:${defendedZones.join(',')}:${underAttackZoneId ?? ''}`;
    if (sig === this.lastTerritorySig) return;
    this.lastTerritorySig = sig;

    const planetOwned = isPlanetConquered(planet, conqueredCities, defendedZones);
    const lowerProgress = getLowerLevelZonesProgress(planet, conqueredCities);
    this.atmosphereMat.color.setHex(planetOwned ? 0x38bdf8 : planet.biome.globeAtmosphere);
    this.atmosphereMat.opacity = planetOwned ? 0.28 : 0.16;

    this.territoryOwnerMap = paintJustCauseTerritoryOverlay(
      this.territoryCanvas,
      planet,
      conqueredCities,
      selectedRegionIndex,
      defendedZones,
      underAttackZoneId
    );
    this.territoryTex.needsUpdate = true;

    planet.regions.forEach((region, idx) => {
      const beacon = this.beacons[idx];
      if (!beacon) return;
      const conqueredTerrs = getZoneConqueredTerritoriesCount(region, conqueredCities);
      const isDone = isZoneConquered(region, conqueredCities);
      const defended = defendedZones.includes(region.id);
      const underAttack = underAttackZoneId === region.id;
      const unlocked = isZoneUnlocked(planet, idx, conqueredCities);
      const isSelected = idx === selectedRegionIndex;
      const tier = ZONE_TIER_STYLES[region.level];

      const colorHex = underAttack
        ? 0xf59e0b
        : isDone
          ? 0x38bdf8
          : !unlocked
            ? 0x64748b
            : isSelected
              ? 0xfacc15
              : region.level === 5
                ? 0xfacc15
                : region.level >= 3
                  ? 0xf43f5e
                  : 0xef4444;
      (beacon.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (beacon.pinMesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      beacon.ringMesh.visible = unlocked || isDone || underAttack;
      beacon.anchor.scale.setScalar((isSelected ? 1.18 : unlocked ? 0.94 : 0.78) * tier.beaconScale);

      beacon.territoryPins.forEach((tp) => {
        const terr = region.territories[tp.territoryIndex];
        const tDone = terr ? isTerritoryConquered(terr, conqueredCities) : false;
        const tUnlocked = unlocked && isDistrictUnlocked(region, tp.territoryIndex, conqueredCities);
        (tp.mesh.material as THREE.MeshBasicMaterial).color.setHex(
          underAttack ? 0xfbbf24 : tDone ? 0x38bdf8 : tUnlocked ? 0xff3b30 : 0x475569
        );
      });

      this.drawBeaconLabel(
        beacon.labelCanvas,
        region,
        conqueredTerrs,
        unlocked,
        isSelected,
        defended,
        underAttack,
        lowerProgress,
        planetOwned
      );
      beacon.labelTex.needsUpdate = true;
    });
  }

  private loop = (now: number): void => {
    if (!this.visible) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.animClock += dt;

    if (!this.dragging && !this.zoomInProgress) {
      this.targetYaw += dt * 0.035;
    }

    const rotLerp = Math.min(1, dt * (this.zoomInProgress ? 10 : 6));
    let diffYaw = (this.targetYaw - this.yaw) % (Math.PI * 2);
    if (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
    if (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
    this.yaw += diffYaw * rotLerp;
    this.pitch += (this.targetPitch - this.pitch) * rotLerp;

    const zLerp = Math.min(1, dt * (this.zoomInProgress ? 7.2 : 6.2));
    this.cameraZ += (this.targetCameraZ - this.cameraZ) * zLerp;
    this.camera.position.z = this.cameraZ;
    this.camera.position.y = THREE.MathUtils.lerp(0, 0.12, THREE.MathUtils.clamp((this.cameraZ - 2.5) / 3.75, 0, 1));

    if (this.zoomInProgress) {
      this.zoomTimer += dt;
      if (this.zoomTimer >= 0.48) {
        const cb = this.zoomDoneCallback;
        this.zoomInProgress = false;
        this.zoomDoneCallback = null;
        if (cb) cb();
      }
    }

    this.planetGroup.rotation.y = this.yaw;
    this.planetGroup.rotation.x = this.pitch;
    this.cloudSphere.rotation.y = this.animClock * 0.04;
    this.orbitalRing.rotation.z = this.animClock * 0.12;

    // Fade out back-hemisphere beacon labels so only crisp front-facing zones appear
    for (const b of this.beacons) {
      const pulse = 1 + Math.sin(this.animClock * 4 + b.index) * 0.1;
      b.ringMesh.scale.setScalar(pulse);

      this.tempDir.copy(b.dir).applyEuler(this.planetGroup.rotation);
      const facing = THREE.MathUtils.clamp((this.tempDir.z - 0.15) * 2.4, 0, 1);
      b.labelSprite.material.opacity = facing;
      b.labelSprite.visible = facing > 0.05;

      for (const tp of b.territoryPins) {
        tp.mesh.rotation.y += dt * 2.2;
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
