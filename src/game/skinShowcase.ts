import * as THREE from 'three';
import { loadGameAssets, type AnimatedRig } from './assets';
import {
  applyMarineSkin,
  createComicHumanMarineRig,
  getActiveMarineSkinId
} from './comicModels';
import { getSunsetEnvTexture } from './textures';
import { MARINE_SKINS, type MarineSkinDef, type MarineSkinId } from './types';

const PORTRAIT_YAW: Record<MarineSkinId, number> = {
  vanguard: Math.PI + 0.42,
  desert_commando: Math.PI - 0.56,
  arctic_ghost: Math.PI + 0.46,
  crimson_ops: Math.PI - 0.42,
  cyber_ronin: Math.PI + 0.72,
  golden_commander: Math.PI - 0.88
};

const RARITY_GLOW: Record<MarineSkinDef['rarity'], number> = {
  COMÚN: 0x38bdf8,
  RARA: 0x38bdf8,
  ÉPICA: 0xe879f9,
  LEGENDARIA: 0xfacc15
};

/**
 * Interactive 360° 3D turntable stage + cached studio-lit PNG portrait generator
 * reusing the exact in-game procedural human Marine rig & skins.
 */
export class SkinShowcase {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1.8, 0.1, 20);
  private turntable = new THREE.Group();
  private pedestalGroup = new THREE.Group();
  private ringOuterMat: THREE.MeshBasicMaterial | null = null;
  private ringInnerMat: THREE.MeshBasicMaterial | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private uplight: THREE.PointLight | null = null;
  private rig: AnimatedRig | null = null;
  private initPromise: Promise<void> | null = null;
  private portraitPromise: Promise<Map<MarineSkinId, string>> | null = null;
  private portraitCache: Map<MarineSkinId, string> | null = null;
  private rafId = 0;
  private lastTime = 0;
  private isOpen = false;
  private isDragging = false;
  private lastPointerX = 0;
  private targetYaw = Math.PI + 0.35;
  private popScale = 1;
  private currentSkin: MarineSkinDef = MARINE_SKINS[0];
  private restoreSkinId: MarineSkinId = 'vanguard';
  private envRt: THREE.WebGLRenderTarget | null = null;
  private clock = 0;
  private resizeObserver: ResizeObserver | null = null;
  private readonly isStudio: boolean;

  constructor(container: HTMLElement, isStudio = false) {
    this.container = container;
    this.isStudio = isStudio;
    this.scene.add(this.turntable);
    this.scene.add(this.pedestalGroup);
    this.buildStudio();
    this.bindPointerDrag();
  }

  private buildStudio(): void {
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 1.35);
    const key = new THREE.DirectionalLight(0xfff7ed, 2.35);
    key.position.set(2.4, 3.8, 3.1);
    const fill = new THREE.DirectionalLight(0xbae6fd, 1.05);
    fill.position.set(-2.6, 1.9, 2.4);
    this.rimLight = new THREE.DirectionalLight(0xfacc15, 2.6);
    this.rimLight.position.set(-2.2, 2.4, -2.8);
    this.uplight = new THREE.PointLight(0xfacc15, 1.9, 5.2);
    this.uplight.position.set(0, 0.32, 1.05);
    this.scene.add(hemi, key, fill, this.rimLight, this.uplight);

    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.34,
      metalness: 0.78
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.8, 0.12, 8), baseMat);
    base.position.y = -0.06;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.62, 0.025, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.85 })
    );
    cap.position.y = 0.01;
    this.ringOuterMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92
    });
    this.ringInnerMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55
    });
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.016, 8, 36), this.ringOuterMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.012;
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.01, 6, 32), this.ringInnerMat);
    ringInner.rotation.x = Math.PI / 2;
    ringInner.position.y = 0.026;
    this.pedestalGroup.add(base, cap, ringOuter, ringInner);
  }

  private bindPointerDrag(): void {
    this.container.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.container.classList.add('grabbing');
      this.container.setPointerCapture(e.pointerId);
    });
    this.container.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.targetYaw += dx * 0.014;
    });
    const endDrag = () => {
      this.isDragging = false;
      this.container.classList.remove('grabbing');
    };
    this.container.addEventListener('pointerup', endDrag);
    this.container.addEventListener('pointercancel', endDrag);
  }

  private ensureInit(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      if (!this.renderer) {
        this.renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true
        });
        const isMobile =
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
          Boolean(window.matchMedia?.('(pointer: coarse)').matches);
        this.renderer.setPixelRatio(
          this.isStudio ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)
        );
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.22;
        this.renderer.domElement.className = 'shop-3d-canvas';
        this.container.appendChild(this.renderer.domElement);
        this.resize();
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.container);
      }
      const assets = await loadGameAssets();
      if (!this.rig) {
        this.rig = createComicHumanMarineRig(assets.guns);
        this.rig.setMode('idle');
        this.rig.root.position.set(0, 0.02, 0);
        this.turntable.add(this.rig.root);
      }
    })().catch((err) => {
      this.initPromise = null;
      throw err;
    });
    return this.initPromise;
  }

  private resize(): void {
    if (!this.renderer) return;
    const w = Math.max(120, this.container.clientWidth || 320);
    const h = Math.max(120, this.container.clientHeight || 205);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.set(0, 1.12, 3.85);
    this.camera.lookAt(0, 0.82, 0);
    this.camera.updateProjectionMatrix();
  }

  private applyThemeLighting(skin: MarineSkinDef): void {
    const accent = new THREE.Color(skin.accentHex);
    const glowHex = skin.rarity === 'COMÚN' ? RARITY_GLOW.COMÚN : accent.getHex();
    if (this.rimLight) this.rimLight.color.setHex(glowHex);
    if (this.uplight) this.uplight.color.setHex(glowHex);
    if (this.ringOuterMat) this.ringOuterMat.color.setHex(glowHex);
    if (this.ringInnerMat) this.ringInnerMat.color.setHex(accent.getHex());
  }

  public isReady(): boolean {
    return Boolean(this.renderer && this.rig);
  }

  public getCanvas(): HTMLCanvasElement | null {
    return this.renderer?.domElement ?? null;
  }

  public open(skin: MarineSkinDef, equippedSkin?: MarineSkinId): void {
    this.isOpen = true;
    this.currentSkin = skin;
    this.restoreSkinId = equippedSkin ?? getActiveMarineSkinId();
    this.targetYaw = PORTRAIT_YAW[skin.id] ?? Math.PI + 0.36;
    this.popScale = 0.9;
    void this.ensureInit().then(() => {
      if (!this.isOpen) return;
      if (this.renderer && !this.envRt) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.envRt = pmrem.fromEquirectangular(getSunsetEnvTexture());
        this.scene.environment = this.envRt.texture;
        this.scene.environmentIntensity = 1.1;
        pmrem.dispose();
      }
      this.resize();
      applyMarineSkin(this.currentSkin.id);
      this.applyThemeLighting(this.currentSkin);
      this.startLoop();
    });
  }

  public setSkin(skin: MarineSkinDef): void {
    this.currentSkin = skin;
    this.targetYaw = PORTRAIT_YAW[skin.id] ?? Math.PI + 0.36;
    this.popScale = 0.88;
    if (this.isOpen && this.rig) {
      applyMarineSkin(skin.id);
      this.applyThemeLighting(skin);
    }
  }

  public getPortraits(): Promise<Map<MarineSkinId, string>> {
    if (this.portraitCache) return Promise.resolve(this.portraitCache);
    if (this.portraitPromise) return this.portraitPromise;
    this.portraitPromise = (async () => {
      await this.ensureInit();
      const r = this.renderer;
      const rig = this.rig;
      const out = new Map<MarineSkinId, string>();
      if (!r || !rig) return out;

      const prevYaw = this.turntable.rotation.y;
      const prevScale = this.turntable.scale.x;
      const prevPedVis = this.pedestalGroup.visible;

      this.pedestalGroup.visible = false;
      this.turntable.scale.setScalar(1);
      r.setSize(256, 256, false);
      this.camera.aspect = 1;
      this.camera.position.set(0, 1.24, 2.38);
      this.camera.lookAt(0, 1.16, 0);
      this.camera.updateProjectionMatrix();

      for (const skin of MARINE_SKINS) {
        applyMarineSkin(skin.id);
        this.applyThemeLighting(skin);
        this.turntable.rotation.y = PORTRAIT_YAW[skin.id];
        rig.update(0.016);
        r.render(this.scene, this.camera);
        out.set(skin.id, r.domElement.toDataURL('image/png'));
      }

      this.pedestalGroup.visible = prevPedVis;
      this.turntable.rotation.y = prevYaw;
      this.turntable.scale.setScalar(prevScale);
      applyMarineSkin(this.isOpen ? this.currentSkin.id : this.restoreSkinId);
      this.applyThemeLighting(this.currentSkin);
      this.resize();
      this.portraitCache = out;
      return out;
    })().catch((err) => {
      this.portraitPromise = null;
      throw err;
    });
    return this.portraitPromise;
  }

  private startLoop(): void {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (!this.isOpen) {
        this.rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.clock += dt;

      if (!this.isDragging) {
        this.targetYaw += dt * 0.48;
      }
      this.turntable.rotation.y += (this.targetYaw - this.turntable.rotation.y) * Math.min(1, dt * 10);
      this.popScale += (1 - this.popScale) * Math.min(1, dt * 12);
      this.turntable.scale.setScalar(this.popScale);

      if (this.ringOuterMat) {
        this.ringOuterMat.opacity = 0.72 + Math.sin(this.clock * 3.2) * 0.22;
      }
      if (this.ringInnerMat) {
        this.ringInnerMat.opacity = 0.35 + Math.cos(this.clock * 2.6) * 0.2;
      }
      this.rig?.update(dt);
      if (this.renderer) {
        this.renderer.render(this.scene, this.camera);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public close(restoreSkinId: MarineSkinId): void {
    this.isOpen = false;
    this.isDragging = false;
    this.restoreSkinId = restoreSkinId;
    this.container.classList.remove('grabbing');
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    applyMarineSkin(restoreSkinId);
  }

  public dispose(): void {
    this.isOpen = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.envRt?.dispose();
    this.envRt = null;
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.renderer = null;
  }
}
