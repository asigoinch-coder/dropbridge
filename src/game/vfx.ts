import * as THREE from 'three';
import { getGlowSpriteTexture, getImpactRingTexture } from './textures';

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

interface RingItem {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface FlashItem {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
}

interface PopupItem {
  sprite: THREE.Sprite;
  tex: THREE.CanvasTexture;
  vy: number;
  life: number;
  maxLife: number;
}

interface TumbleItem {
  group: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

export class VfxManager {
  private readonly scene: THREE.Scene;
  private particles: ParticleItem[] = [];
  private rings: RingItem[] = [];
  private flashes: FlashItem[] = [];
  private popups: PopupItem[] = [];
  private tumbles: TumbleItem[] = [];

  private particleGeo = new THREE.BoxGeometry(0.22, 0.16, 0.28);
  private burstMaterials = new Map<number, THREE.MeshStandardMaterial>();
  public headless = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnMuzzleFlash(x: number, y: number, z: number, color: number): void {
    if (this.headless) return;
    const mat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(0.85, 0.85, 1);
    this.scene.add(sprite);
    this.flashes.push({ sprite, life: 0.06, maxLife: 0.06 });
  }

  public spawnImpactRing(x: number, y: number, z: number, color = 0xbae6fd, scale = 1.6): void {
    if (this.headless) return;
    const mat = new THREE.SpriteMaterial({
      map: getImpactRingTexture(),
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(scale * 0.45, scale * 0.45, 1);
    this.scene.add(sprite);
    this.rings.push({
      sprite,
      life: 0.16,
      maxLife: 0.16,
      startScale: scale * 0.45,
      endScale: scale
    });
  }

  public spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    if (this.headless) return;
    let mat = this.burstMaterials.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
      this.burstMaterials.set(color, mat);
    }
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.8 + Math.random() * 6.5;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 3.6 + Math.random() * 5.2,
        vz: Math.sin(angle) * speed - 1.2,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.48,
        maxLife: 0.48
      });
    }
  }

  public spawnPopup(x: number, y: number, z: number, text: string, color = '#ffffff'): void {
    if (this.headless) return;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.font = '900 48px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 11;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText(text, 128, 48);
    ctx.fillStyle = color;
    ctx.fillText(text, 128, 48);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(2.3, 0.86, 1);
    this.scene.add(sprite);

    this.popups.push({
      sprite,
      tex,
      vy: 2.8,
      life: 0.72,
      maxLife: 0.72
    });
  }

  public spawnTumble(group: THREE.Group, baseScale = 1): void {
    if (this.headless) {
      group.removeFromParent();
      return;
    }
    this.tumbles.push({
      group,
      vx: (Math.random() - 0.5) * 5.5,
      vy: 4.2 + Math.random() * 2.5,
      vz: -5.5 - Math.random() * 4.0,
      rx: (Math.random() - 0.5) * 14,
      rz: (Math.random() - 0.5) * 14,
      baseScale,
      life: 0.42,
      maxLife: 0.42
    });
  }

  public clear(): void {
    for (const p of this.particles) this.scene.remove(p.mesh);
    for (const r of this.rings) {
      this.scene.remove(r.sprite);
      r.sprite.material.dispose();
    }
    for (const f of this.flashes) {
      this.scene.remove(f.sprite);
      f.sprite.material.dispose();
    }
    for (const pop of this.popups) {
      this.scene.remove(pop.sprite);
      pop.sprite.material.dispose();
      pop.tex.dispose();
    }
    for (const t of this.tumbles) t.group.removeFromParent();
    this.particles = [];
    this.rings = [];
    this.flashes = [];
    this.popups = [];
    this.tumbles = [];
  }

  public update(dt: number): void {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.sprite);
        f.sprite.material.dispose();
        this.flashes.splice(i, 1);
      } else {
        f.sprite.material.opacity = f.life / f.maxLife;
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.sprite);
        r.sprite.material.dispose();
        this.rings.splice(i, 1);
      } else {
        const t = 1 - r.life / r.maxLife;
        const s = r.startScale + (r.endScale - r.startScale) * t;
        r.sprite.scale.set(s, s, 1);
        r.sprite.material.opacity = 1 - t;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 16 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.sprite.position.y += pop.vy * dt;
      pop.vy *= 0.94;
      pop.sprite.material.opacity = Math.min(1, (pop.life / pop.maxLife) * 1.5);
      if (pop.life <= 0) {
        this.scene.remove(pop.sprite);
        pop.sprite.material.dispose();
        pop.tex.dispose();
        this.popups.splice(i, 1);
      }
    }

    for (let i = this.tumbles.length - 1; i >= 0; i--) {
      const t = this.tumbles[i];
      t.life -= dt;
      t.vy -= 18 * dt;
      t.group.position.x += t.vx * dt;
      t.group.position.y = Math.max(0, t.group.position.y + t.vy * dt);
      t.group.position.z += t.vz * dt;
      t.group.rotation.x += t.rx * dt;
      t.group.rotation.z += t.rz * dt;
      const ratio = Math.max(0.01, t.life / t.maxLife);
      t.group.scale.setScalar(t.baseScale * ratio);
      if (t.life <= 0) {
        t.group.removeFromParent();
        this.tumbles.splice(i, 1);
      }
    }
  }
}
