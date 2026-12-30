import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { PlanetId } from './campaign';

// ---------------------------------------------------------------------------
// 1. Filmic Color Grading + Split-Toning + Vignette + Hit Chromatic Aberration
// ---------------------------------------------------------------------------
interface BiomeGrading {
  shadowTint: THREE.Color;
  highlightTint: THREE.Color;
  contrast: number;
  saturation: number;
  vignette: number;
}

const BIOME_GRADING: Record<PlanetId, BiomeGrading> = {
  valkar: {
    shadowTint: new THREE.Color(0x0c2430),
    highlightTint: new THREE.Color(0xffe1ad),
    contrast: 1.03,
    saturation: 1.04,
    vignette: 0.16
  },
  kryos: {
    shadowTint: new THREE.Color(0x0c2240),
    highlightTint: new THREE.Color(0xd6f6ff),
    contrast: 1.04,
    saturation: 1.05,
    vignette: 0.16
  },
  pyros: {
    shadowTint: new THREE.Color(0x281814),
    highlightTint: new THREE.Color(0xffc985),
    contrast: 1.05,
    saturation: 1.06,
    vignette: 0.18
  },
  nexo: {
    shadowTint: new THREE.Color(0x201848),
    highlightTint: new THREE.Color(0xd8f3ff),
    contrast: 1.04,
    saturation: 1.06,
    vignette: 0.2
  }
};

const COLOR_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uShadowTint: { value: new THREE.Color(0x0c2430) },
    uHighlightTint: { value: new THREE.Color(0xffe1ad) },
    uContrast: { value: 1.03 },
    uSaturation: { value: 1.04 },
    uVignette: { value: 0.16 },
    uChroma: { value: 0.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uChroma;
    varying vec2 vUv;

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      vec2 off = dir * uChroma * (0.4 + dist * 1.4);

      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;

      // Subtle luminance-weighted split-toning (cool shadows, warm/tinted highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float sMask = pow(max(1.0 - luma, 0.0001), 1.6);
      float hMask = pow(max(luma, 0.0001), 1.4);
      col += uShadowTint * 0.08 * sMask;
      col = mix(col, col * mix(vec3(1.0), uHighlightTint, 0.16), hMask);

      // Filmic S-curve contrast & saturation
      col = (col - 0.5) * uContrast + 0.5;
      float gray = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(gray), col, uSaturation);

      // Soft cinematic edge vignette
      float vig = smoothstep(0.42, 1.12, dist * 1.48);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
};

const SPACE_GRADING: BiomeGrading = {
  shadowTint: new THREE.Color(0x050b18),
  highlightTint: new THREE.Color(0xdbeafe),
  contrast: 1.07,
  saturation: 1.12,
  vignette: 0.22
};

export interface CinematicGradingRig {
  pass: ShaderPass;
  setBiome: (id: PlanetId) => void;
  setSpaceMode: (enabled: boolean) => void;
  pulseChroma: (amount: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createCinematicColorGradingPass(): CinematicGradingRig {
  const pass = new ShaderPass(COLOR_GRADING_SHADER);
  let activeId: PlanetId = 'valkar';
  let spaceMode = false;
  let chromaBoost = 0;

  const applyGrading = (g: BiomeGrading) => {
    pass.uniforms.uShadowTint.value.copy(g.shadowTint);
    pass.uniforms.uHighlightTint.value.copy(g.highlightTint);
    pass.uniforms.uContrast.value = g.contrast;
    pass.uniforms.uSaturation.value = g.saturation;
    pass.uniforms.uVignette.value = g.vignette;
  };
  applyGrading(BIOME_GRADING.valkar);

  return {
    pass,
    setBiome(id: PlanetId) {
      if (id === activeId) return;
      activeId = id;
      if (!spaceMode) applyGrading(BIOME_GRADING[id]);
    },
    setSpaceMode(enabled: boolean) {
      if (enabled === spaceMode) return;
      spaceMode = enabled;
      applyGrading(enabled ? SPACE_GRADING : BIOME_GRADING[activeId]);
    },
    pulseChroma(amount: number) {
      chromaBoost = Math.min(0.0055, Math.max(chromaBoost, amount));
    },
    update(dt: number) {
      if (chromaBoost > 0) {
        chromaBoost = Math.max(0, chromaBoost - dt * 0.015);
      }
      pass.uniforms.uChroma.value = chromaBoost;
    },
    dispose() {
      pass.dispose();
    }
  };
}

// ---------------------------------------------------------------------------
// 2. Horizon Centerpieces, Volumetric God Rays & Procedural Instancing
// ---------------------------------------------------------------------------
function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const VOLUMETRIC_RAY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VOLUMETRIC_RAY_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    // Taper softly toward sides & fade smoothly at source and ground
    float sideFade = pow(max(sin(vUv.x * 3.14159265), 0.0001), 2.4);
    float lenFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
    float shimmer = 0.72 + 0.28 * sin(vUv.x * 16.0 + uTime * 0.65 + uSeed)
                        * (0.85 + 0.15 * sin(vUv.y * 10.0 - uTime * 0.4 + uSeed * 1.7));
    float alpha = sideFade * lenFade * shimmer * uOpacity;
    gl_FragColor = vec4(uColor * (1.25 + lenFade * 0.4), alpha);
  }
`;

const ACCRETION_DISK_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    float ring = smoothstep(0.32, 0.43, r) * smoothstep(1.0, 0.56, r);
    float swirl = 0.5 + 0.5 * sin(a * 6.0 - r * 14.0 + uTime * 1.35);
    float fine = 0.5 + 0.5 * sin(a * 11.0 + r * 24.0 - uTime * 2.1);
    float heat = clamp((1.0 - smoothstep(0.32, 0.92, r)) * 0.75 + swirl * 0.35 + fine * 0.2, 0.0, 1.0);
    vec3 col = mix(uOuterColor, uInnerColor, heat) * (0.95 + (1.0 - r) * 0.55);
    float alpha = ring * (0.48 + swirl * 0.26);
    gl_FragColor = vec4(col, alpha);
  }
`;

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float wave = sin(vUv.x * 8.0 + uTime * 0.55) * 0.11 + sin(vUv.x * 15.0 - uTime * 0.32) * 0.05;
    float y = vUv.y + wave;
    float band = smoothstep(0.18, 0.52, y) * smoothstep(0.95, 0.52, y);
    float curtains = 0.45 + 0.55 * pow(max(0.5 + 0.5 * sin(vUv.x * 26.0 + uTime * 0.7), 0.0001), 2.0);
    float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    vec3 c1 = vec3(0.08, 0.92, 0.78);
    vec3 c2 = vec3(0.35, 0.45, 1.0);
    vec3 col = mix(c1, c2, smoothstep(0.3, 0.85, y)) * 1.05;
    gl_FragColor = vec4(col, band * curtains * edge * 0.26);
  }
`;

const CORONA_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uCoreRadius;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    float d = length(vUv * 2.0 - 1.0);
    float core = smoothstep(uCoreRadius + 0.08, uCoreRadius - 0.05, d);
    float glow = pow(max(1.0 - d, 0.0001), 2.4);
    vec3 col = uColor * (core * 1.35 + glow * uIntensity);
    float alpha = clamp(core + glow * 0.72, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

const RAY_COLORS: Record<PlanetId, { color: number; opacity: number }> = {
  valkar: { color: 0xffd28a, opacity: 0.08 },
  kryos: { color: 0x7dd3fc, opacity: 0.07 },
  pyros: { color: 0xff7a2f, opacity: 0.09 },
  nexo: { color: 0xc084fc, opacity: 0.08 }
};

export interface BiomeHorizonRig {
  group: THREE.Group;
  setBiome: (id: PlanetId) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createBiomeHorizonRig(): BiomeHorizonRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  let clock = 0;

  // --- Shared Volumetric God Rays slicing diagonally from the celestial body ---
  const rayGroup = new THREE.Group();
  rayGroup.position.set(15, 14, -92);
  const rayMats: THREE.ShaderMaterial[] = [];
  const rayMeshes: THREE.Mesh[] = [];
  const rayGeo = track(new THREE.PlaneGeometry(16, 78));
  for (let i = 0; i < 6; i++) {
    const mat = track(
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_RAY_VERT,
        fragmentShader: VOLUMETRIC_RAY_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color(0xffd28a) },
          uTime: { value: 0 },
          uOpacity: { value: 0.08 },
          uSeed: { value: i * 1.9 + 0.7 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false
      })
    );
    rayMats.push(mat);
    const mesh = new THREE.Mesh(rayGeo, mat);
    const spread = (i - 2.5) * 11;
    mesh.position.set(spread, -4 + (i % 2) * 3, -i * 1.2);
    mesh.rotation.z = -0.34 + i * 0.135;
    rayMeshes.push(mesh);
    rayGroup.add(mesh);
  }
  group.add(rayGroup);

  // --- Valkar-IV: Lateral Golden Desert Sun + Shattered Orbital Ring ---
  const valkarGroup = new THREE.Group();
  valkarGroup.position.set(16.5, 23, -104);
  const vSunMat = track(
    new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_RAY_VERT,
      fragmentShader: CORONA_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(0xffcc66) },
        uCoreRadius: { value: 0.2 },
        uIntensity: { value: 0.65 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  const vSun = new THREE.Mesh(track(new THREE.PlaneGeometry(34, 34)), vSunMat);
  const vRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.22,
      fog: false
    })
  );
  const vRing = new THREE.Mesh(track(new THREE.TorusGeometry(20, 0.65, 6, 48, Math.PI * 1.35)), vRingMat);
  vRing.rotation.set(1.22, 0.16, 0.42);
  vRing.position.set(0, -1, -4);
  valkarGroup.add(vSun, vRing);
  group.add(valkarGroup);

  // --- Kryos-9: Lateral Polar Ice Sun + Animated GLSL Aurora Curtain ---
  const kryosGroup = new THREE.Group();
  kryosGroup.visible = false;
  kryosGroup.position.set(0, 21.5, -104);
  const kSunMat = track(
    new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_RAY_VERT,
      fragmentShader: CORONA_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(0x9be7ff) },
        uCoreRadius: { value: 0.14 },
        uIntensity: { value: 0.55 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  const kSun = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 28)), kSunMat);
  kSun.position.set(-16.5, 3, -2);
  const auroraMat = track(
    new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_RAY_VERT,
      fragmentShader: AURORA_FRAG,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    })
  );
  const aurora = new THREE.Mesh(track(new THREE.PlaneGeometry(148, 36)), auroraMat);
  aurora.position.set(0, 12, 4);
  kryosGroup.add(kSun, aurora);
  group.add(kryosGroup);

  // --- Pyros-Prime: Lateral Eclipsed Molten Caldera + Blazing Plasma Ring ---
  const pyrosGroup = new THREE.Group();
  pyrosGroup.visible = false;
  pyrosGroup.position.set(16.0, 22.5, -104);
  const pDiskMat = track(
    new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_RAY_VERT,
      fragmentShader: ACCRETION_DISK_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uInnerColor: { value: new THREE.Color(0xfff1a8) },
        uOuterColor: { value: new THREE.Color(0xff4e08) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    })
  );
  const pDisk = new THREE.Mesh(track(new THREE.PlaneGeometry(38, 38)), pDiskMat);
  const pCore = new THREE.Mesh(
    track(new THREE.SphereGeometry(6.2, 24, 20)),
    track(new THREE.MeshBasicMaterial({ color: 0x0b0504, fog: false }))
  );
  pyrosGroup.add(pDisk, pCore);
  group.add(pyrosGroup);

  // --- Nexo Zero: Lateral Singularity Black Hole + Tilted Spinning Accretion Disk ---
  const nexoGroup = new THREE.Group();
  nexoGroup.visible = false;
  nexoGroup.position.set(16.5, 23, -104);
  const nDiskMat = track(
    new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_RAY_VERT,
      fragmentShader: ACCRETION_DISK_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uInnerColor: { value: new THREE.Color(0xfef08a) },
        uOuterColor: { value: new THREE.Color(0x9333ea) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    })
  );
  const nDiskFlat = new THREE.Mesh(track(new THREE.PlaneGeometry(40, 40)), nDiskMat);
  nDiskFlat.rotation.set(1.22, -0.08, 0.22);
  const nHaloMat = track(
    new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_RAY_VERT,
      fragmentShader: CORONA_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(0xd946ef) },
        uCoreRadius: { value: 0.34 },
        uIntensity: { value: 0.85 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  const nHalo = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 24)), nHaloMat);
  nHalo.position.z = -1;
  const nVoid = new THREE.Mesh(
    track(new THREE.SphereGeometry(6.2, 28, 22)),
    track(new THREE.MeshBasicMaterial({ color: 0x020108, fog: false }))
  );
  const nPhotonRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(6.7, 0.3, 10, 48)),
    track(new THREE.MeshBasicMaterial({ color: 0x67e8f9, fog: false }))
  );
  nexoGroup.add(nHalo, nDiskFlat, nVoid, nPhotonRing);
  group.add(nexoGroup);

  // --- Procedural Instanced Distant Architecture (1 draw call per biome!) ---
  const dummy = new THREE.Object3D();
  const buildInstancedField = (
    count: number,
    seed: number,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    place: (i: number, rand: () => number, out: THREE.Object3D) => void
  ) => {
    track(geo);
    track(mat);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.frustumCulled = false;
    const rand = seededRand(seed);
    for (let i = 0; i < count; i++) {
      place(i, rand, dummy);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  };

  // Valkar distant sandstone mesas
  const vInst = buildInstancedField(
    44,
    101,
    new THREE.BoxGeometry(4.6, 1, 4.6),
    new THREE.MeshStandardMaterial({ color: 0xb07c4f, roughness: 0.92, metalness: 0.05 }),
    (i, r, o) => {
      const side = i % 2 === 0 ? -1 : 1;
      const h = 8 + r() * 24;
      o.position.set(side * (24 + r() * 44), h * 0.5 - 2, -16 - r() * 92);
      o.scale.set(0.9 + r() * 2.1, h, 0.9 + r() * 1.9);
      o.rotation.set(0, r() * Math.PI, 0);
    }
  );
  valkarGroup.visible = true;
  const valkarField = vInst;
  group.add(valkarField);

  // Kryos distant glacial cathedral spires
  const kryosField = buildInstancedField(
    48,
    202,
    new THREE.ConeGeometry(3.2, 1, 5),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.3,
      roughness: 0.22,
      metalness: 0.35,
      flatShading: true
    }),
    (i, r, o) => {
      const side = i % 2 === 0 ? -1 : 1;
      const h = 10 + r() * 28;
      o.position.set(side * (22 + r() * 44), h * 0.5 - 2.5, -14 - r() * 94);
      o.scale.set(0.8 + r() * 1.8, h, 0.8 + r() * 1.8);
      o.rotation.set(0, r() * Math.PI, side * (r() * 0.14));
    }
  );
  kryosField.visible = false;
  group.add(kryosField);

  // Pyros distant obsidian basalt spires
  const pyrosField = buildInstancedField(
    48,
    303,
    new THREE.ConeGeometry(3.0, 1, 6),
    new THREE.MeshStandardMaterial({
      color: 0x1c1412,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.28,
      roughness: 0.78,
      metalness: 0.32,
      flatShading: true
    }),
    (i, r, o) => {
      const side = i % 2 === 0 ? -1 : 1;
      const h = 12 + r() * 30;
      o.position.set(side * (22 + r() * 44), h * 0.5 - 2.5, -14 - r() * 94);
      o.scale.set(0.8 + r() * 1.7, h, 0.8 + r() * 1.7);
      o.rotation.set(0, r() * Math.PI, side * -r() * 0.12);
    }
  );
  pyrosField.visible = false;
  group.add(pyrosField);

  // Nexo shattered orbital station wreckage orbiting cleanly around the lateral Singularity in upper sky
  const nexoDebris = buildInstancedField(
    52,
    404,
    new THREE.BoxGeometry(1.8, 0.55, 3.8),
    new THREE.MeshStandardMaterial({
      color: 0x312e81,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.42,
      roughness: 0.32,
      metalness: 0.82
    }),
    (_i, r, o) => {
      const ang = r() * Math.PI * 2;
      const dist = 9 + r() * 8;
      o.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist * 0.65, (r() - 0.5) * 14);
      const s = 0.45 + r() * 1.1;
      o.scale.set(s, s * (0.4 + r() * 0.9), s);
      o.rotation.set(r() * Math.PI, r() * Math.PI, r() * Math.PI);
    }
  );
  nexoDebris.position.set(16.5, 25, -96);
  nexoDebris.visible = false;
  group.add(nexoDebris);

  return {
    group,
    setBiome(id: PlanetId) {
      valkarGroup.visible = id === 'valkar';
      valkarField.visible = id === 'valkar';
      kryosGroup.visible = id === 'kryos';
      kryosField.visible = id === 'kryos';
      pyrosGroup.visible = id === 'pyros';
      pyrosField.visible = id === 'pyros';
      nexoGroup.visible = id === 'nexo';
      nexoDebris.visible = id === 'nexo';
      const sideSign = id === 'kryos' ? -1 : 1;
      rayGroup.position.x = sideSign * 15;
      for (let i = 0; i < rayMeshes.length; i++) {
        rayMeshes[i].rotation.z = sideSign * (-0.34 + i * 0.08);
      }
      const rc = RAY_COLORS[id];
      for (const m of rayMats) {
        m.uniforms.uColor.value.setHex(rc.color);
        m.uniforms.uOpacity.value = rc.opacity;
      }
    },
    update(dt: number) {
      clock += dt;
      for (const m of rayMats) {
        m.uniforms.uTime.value = clock;
      }
      if (kryosGroup.visible) {
        auroraMat.uniforms.uTime.value = clock;
      }
      if (pyrosGroup.visible) {
        pDiskMat.uniforms.uTime.value = clock;
      }
      if (nexoGroup.visible) {
        nDiskMat.uniforms.uTime.value = clock;
        nDiskFlat.rotation.z = 0.22 + clock * 0.06;
        nexoDebris.rotation.z = clock * 0.018;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    }
  };
}
