import * as THREE from 'three';
import { type PlanetDef } from './campaign';
import { SoundController } from './audio';
import { VfxManager } from './vfx';

interface SpaceAsteroid {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotSpeedX: number;
  rotSpeedY: number;
  speedZ: number;
  hit: boolean;
}

interface SpaceEnergyRing {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  collected: boolean;
}

interface WarpStreak {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speed: number;
}

export interface SpaceCallbacks {
  onVictory: (bonusCoins: number, scoreEarned: number) => void;
  onDefeat: (scoreEarned: number) => void;
  onToast: (msg: string) => void;
}

export interface DropshipRig {
  group: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  landingGear: THREE.Group;
}

export function createVanguardDropship(withLandingGear = false): DropshipRig {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.68,
    roughness: 0.28
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.78,
    roughness: 0.28
  });
  const darkArmorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.8,
    roughness: 0.34
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
    metalness: 0.9,
    roughness: 0.12
  });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.75, 6), hullMat);
  body.rotation.x = -Math.PI / 2;
  const cowling = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 0.7), darkArmorMat);
  cowling.position.set(0, 0.02, 0.85);
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.72), hullMat);
  finL.position.set(-0.58, 0.35, 0.72);
  finL.rotation.z = 0.24;
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.72), hullMat);
  finR.position.set(0.58, 0.35, 0.72);
  finR.rotation.z = -0.24;
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.05), trimMat);
  wingL.position.set(-0.95, -0.06, 0.35);
  wingL.rotation.y = 0.32;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.05), trimMat);
  wingR.position.set(0.95, -0.06, 0.35);
  wingR.rotation.y = -0.32;
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), canopyMat);
  canopy.scale.set(0.75, 0.62, 1.65);
  canopy.position.set(0, 0.34, -0.15);

  const thrusterFlames: THREE.Mesh[] = [];
  const nozzleRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (const tx of [-0.52, 0.52]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 1.05, 8), darkArmorMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(tx, -0.04, 0.78);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 6, 14), nozzleRingMat);
    ring.position.set(tx, -0.04, 1.28);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 1.05, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(tx, -0.04, 1.78);
    ship.add(pod, ring, flame);
    thrusterFlames.push(flame);
  }

  const landingGear = new THREE.Group();
  landingGear.visible = withLandingGear;
  if (withLandingGear) {
    const strutGeo = new THREE.CylinderGeometry(0.05, 0.065, 0.48, 6);
    const padGeo = new THREE.CylinderGeometry(0.15, 0.19, 0.07, 8);
    const gearCoords: Array<[number, number, number, number]> = [
      [0, -0.72, 0, 0],
      [-0.6, 0.48, 0.16, -0.1],
      [0.6, 0.48, -0.16, -0.1]
    ];
    for (const [gx, gz, rz, rx] of gearCoords) {
      const strut = new THREE.Mesh(strutGeo, darkArmorMat);
      strut.position.set(gx, -0.34, gz);
      strut.rotation.set(rx, 0, rz);
      const pad = new THREE.Mesh(padGeo, trimMat);
      pad.position.set(gx * 1.08, -0.56, gz);
      landingGear.add(strut, pad);
    }
  }

  ship.add(body, cowling, finL, finR, wingL, wingR, canopy, landingGear);
  return { group: ship, thrusterFlames, landingGear };
}

export class SpaceTravelController {
  private readonly scene: THREE.Scene;
  private readonly vfx: VfxManager;
  private readonly sound: SoundController;
  private readonly callbacks: SpaceCallbacks;

  private root: THREE.Group | null = null;
  private shipGroup: THREE.Group | null = null;
  private thrusterFlames: THREE.Mesh[] = [];
  private planetMesh: THREE.Group | null = null;
  private streaks: WarpStreak[] = [];
  private asteroids: SpaceAsteroid[] = [];
  private rings: SpaceEnergyRing[] = [];
  private asteroidGeos: THREE.BufferGeometry[] = [];

  public active = false;
  public targetPlanetIndex = 0;
  public targetPlanetName = '';
  public shipX = 0;
  public targetX = 0;
  public hull = 3;
  public readonly maxHull = 3;
  public progress = 0;
  public collectedCoins = 0;
  public scoreEarned = 0;

  private readonly totalDuration = 17.5;
  private elapsed = 0;
  private spawnTimer = 0.5;
  private invulnTimer = 0;
  private stepCount = 0;

  constructor(scene: THREE.Scene, vfx: VfxManager, sound: SoundController, callbacks: SpaceCallbacks) {
    this.scene = scene;
    this.vfx = vfx;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public start(targetPlanet: PlanetDef): void {
    this.stop();
    this.active = true;
    this.targetPlanetIndex = targetPlanet.order - 1;
    this.targetPlanetName = targetPlanet.name;
    this.shipX = 0;
    this.targetX = 0;
    this.hull = this.maxHull;
    this.progress = 0;
    this.collectedCoins = 0;
    this.scoreEarned = 0;
    this.elapsed = 0;
    this.spawnTimer = 0.45;
    this.invulnTimer = 0;
    this.stepCount = 0;

    this.buildScene(targetPlanet);
    this.callbacks.onToast(`🚀 RUMBO A ${targetPlanet.name.toUpperCase()} — ¡ESQUIVA ASTEROIDES!`);
  }

  private buildScene(targetPlanet: PlanetDef): void {
    const group = new THREE.Group();

    // Displaced rock geometries reused across asteroids
    this.asteroidGeos = [0, 1, 2].map((seed) => {
      const g = new THREE.DodecahedronGeometry(1, 1);
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n =
          0.82 +
          0.32 *
            Math.abs(Math.sin(vx * 4.2 + seed * 1.9 + vy * 3.1) * Math.cos(vz * 3.7 + seed));
        pos.setXYZ(i, vx * n, vy * n, vz * n);
      }
      g.computeVertexNormals();
      return g;
    });

    // Warp starfield streaks + distant star dots across the full space frame
    const streakGeo = new THREE.BoxGeometry(0.06, 0.06, 2.2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72
    });
    for (let i = 0; i < 190; i++) {
      const sx = (Math.random() - 0.5) * 34;
      const sy = -12 + Math.random() * 26;
      if (Math.abs(sx) < 4.2 && Math.abs(sy - 0.8) < 1.8) continue;
      const sz = -65 + Math.random() * 82;
      const m = new THREE.Mesh(streakGeo, streakMat);
      m.position.set(sx, sy, sz);
      group.add(m);
      this.streaks.push({ mesh: m, x: sx, y: sy, z: sz, speed: 34 + (i % 5) * 7 });
    }

    const starPos = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 84;
      starPos[i * 3 + 1] = -26 + Math.random() * 58;
      starPos[i * 3 + 2] = -95 - Math.random() * 15;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const bgStars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.45, transparent: true, opacity: 0.8, fog: false })
    );
    group.add(bgStars);

    // Destination Planet ahead in deep space
    const pGroup = new THREE.Group();
    pGroup.position.set(0, 3.6, -78);
    pGroup.scale.setScalar(0.55);
    const pMesh = new THREE.Mesh(
      new THREE.SphereGeometry(9.5, 28, 20),
      new THREE.MeshStandardMaterial({
        color: targetPlanet.biome.globePrimary,
        emissive: targetPlanet.biome.globeSecondary,
        emissiveIntensity: 0.35,
        roughness: 0.65,
        metalness: 0.15,
        fog: false
      })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(10.35, 24, 16),
      new THREE.MeshBasicMaterial({
        color: targetPlanet.biome.globeAtmosphere,
        transparent: true,
        opacity: 0.24,
        side: THREE.BackSide,
        fog: false
      })
    );
    pGroup.add(pMesh, halo);
    if (targetPlanet.id === 'nexo') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(13.8, 0.45, 8, 36),
        new THREE.MeshBasicMaterial({
          color: 0xc084fc,
          transparent: true,
          opacity: 0.65,
          fog: false
        })
      );
      ring.rotation.x = Math.PI * 0.42;
      ring.rotation.y = 0.28;
      pGroup.add(ring);
    }
    group.add(pGroup);
    this.planetMesh = pGroup;

    // 3D Vanguard Dropship Starfighter
    const rig = createVanguardDropship(false);
    rig.group.position.set(0, 0.7, 5.4);
    this.thrusterFlames = rig.thrusterFlames;
    group.add(rig.group);
    this.shipGroup = rig.group;

    this.scene.add(group);
    this.root = group;
  }

  public setTargetX(x: number): void {
    this.targetX = Math.max(-3.4, Math.min(3.4, x));
  }

  private asteroidMat: THREE.MeshStandardMaterial | null = null;

  private spawnAsteroidRow(): void {
    if (!this.root) return;
    this.stepCount += 1;
    if (!this.asteroidMat) {
      this.asteroidMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        emissive: 0x451a03,
        emissiveIntensity: 0.22,
        roughness: 0.88,
        metalness: 0.15
      });
    }
    const rockMat = this.asteroidMat;

    // Guarantee at least one clear 2.0m wide lane
    const safeLaneX = (Math.random() - 0.5) * 5.2;
    const count = this.progress > 0.5 ? 3 : 2;
    const speed = 26 + this.progress * 11;

    for (let i = 0; i < count; i++) {
      let ax = -3.4 + Math.random() * 6.8;
      if (Math.abs(ax - safeLaneX) < 1.95) {
        ax = ax < safeLaneX ? safeLaneX - 2.1 : safeLaneX + 2.1;
        if (Math.abs(ax) > 3.55) continue;
      }
      const radius = 0.78 + Math.random() * 0.42;
      const geo = this.asteroidGeos[(this.stepCount + i) % this.asteroidGeos.length];
      const mesh = new THREE.Mesh(geo, rockMat);
      mesh.scale.setScalar(radius);
      const az = -58 - i * 3.5;
      const ay = 0.65 + (Math.random() - 0.5) * 0.3;
      mesh.position.set(ax, ay, az);
      this.root.add(mesh);
      this.asteroids.push({
        mesh,
        x: ax,
        y: ay,
        z: az,
        radius,
        rotSpeedX: (Math.random() - 0.5) * 3.8,
        rotSpeedY: (Math.random() - 0.5) * 3.8,
        speedZ: speed,
        hit: false
      });
    }

    // Spawn a collectible energy ring inside the safe lane on every 2nd row
    if (this.stepCount % 2 === 0) {
      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.12, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      ringMesh.position.set(safeLaneX, 0.7, -58);
      this.root.add(ringMesh);
      this.rings.push({ mesh: ringMesh, x: safeLaneX, z: -58, collected: false });
    }
  }

  public update(dt: number, keyDir: number, isAutoplay: boolean): void {
    if (!this.active || !this.root || !this.shipGroup) return;

    if (isAutoplay) {
      let bestX = this.shipX;
      let bestScore = -1e9;
      for (let cx = -3.35; cx <= 3.36; cx += 0.35) {
        let sc = -Math.abs(cx - this.shipX) * 4;
        for (const a of this.asteroids) {
          if (a.z < -26 || a.z > 6.8) continue;
          const distX = Math.abs(cx - a.x);
          if (distX < a.radius + 1.05) {
            const urgency = 1 - Math.max(0, (5.4 - a.z) / 32);
            sc -= 950 * urgency;
          }
        }
        for (const r of this.rings) {
          if (!r.collected && r.z > -28 && r.z < 5.8) {
            sc += Math.max(0, 1 - Math.abs(cx - r.x) / 1.5) * 180;
          }
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestX = cx;
        }
      }
      this.targetX = bestX;
    } else if (keyDir !== 0) {
      this.setTargetX(this.targetX + keyDir * 11.2 * dt);
    }

    const prevX = this.shipX;
    this.shipX += (this.targetX - this.shipX) * Math.min(1, dt * 13);
    const bank = Math.max(-0.55, Math.min(0.55, -((this.shipX - prevX) / Math.max(dt, 0.008)) * 0.036));
    this.shipGroup.position.x = this.shipX;
    this.shipGroup.rotation.z += (bank - this.shipGroup.rotation.z) * Math.min(1, dt * 12);

    this.elapsed += dt;
    this.progress = Math.min(1, this.elapsed / this.totalDuration);

    for (let i = 0; i < this.thrusterFlames.length; i++) {
      this.thrusterFlames[i].scale.y = 0.85 + Math.sin(this.elapsed * 28 + i) * 0.25;
    }

    if (this.planetMesh) {
      this.planetMesh.rotation.y += dt * 0.18;
      this.planetMesh.scale.setScalar(0.52 + this.progress * 0.95);
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.shipGroup.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.shipGroup.visible = true;
    }

    // Move warp starfield streaks
    for (const s of this.streaks) {
      s.z += s.speed * dt;
      if (s.z > 16) s.z = -66;
      s.mesh.position.z = s.z;
    }

    if (this.elapsed < this.totalDuration - 2.2) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.58, 0.95 - this.progress * 0.3);
        this.spawnAsteroidRow();
      }
    }

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i];
      a.z += a.speedZ * dt;
      a.mesh.position.z = a.z;
      a.mesh.rotation.x += a.rotSpeedX * dt;
      a.mesh.rotation.y += a.rotSpeedY * dt;

      if (!a.hit && this.invulnTimer <= 0 && Math.abs(a.z - 5.4) < a.radius + 0.8) {
        if (Math.abs(a.x - this.shipX) < a.radius + 0.65) {
          a.hit = true;
          this.hull = Math.max(0, this.hull - 1);
          this.invulnTimer = 1.15;
          this.vfx.spawnBurst(this.shipX, 0.8, 5.0, 0xef4444, 18);
          this.sound.playDamage();
          this.callbacks.onToast(`💥 ¡IMPACTO DE ASTEROIDE! ESCUDO ${this.hull}/${this.maxHull}`);
          if (this.hull <= 0) {
            this.active = false;
            this.callbacks.onDefeat(this.scoreEarned);
            return;
          }
        }
      }

      if (a.z > 15) {
        this.root.remove(a.mesh);
        this.asteroids.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.z += 28 * dt;
      r.mesh.position.z = r.z;
      r.mesh.rotation.y += dt * 3;
      if (!r.collected && Math.abs(r.z - 5.4) < 1.25 && Math.abs(r.x - this.shipX) < 1.35) {
        r.collected = true;
        this.collectedCoins += 8;
        this.scoreEarned += 150;
        this.vfx.spawnBurst(this.shipX, 0.8, 5.0, 0xfacc15, 14);
        this.sound.playUpgrade();
        this.root.remove(r.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      if (r.z > 15) {
        this.root.remove(r.mesh);
        this.rings.splice(i, 1);
      }
    }

    if (this.progress >= 1 && this.asteroids.every((a) => a.z > 8)) {
      const clearBonus = 20 + this.collectedCoins;
      this.active = false;
      this.callbacks.onVictory(clearBonus, this.scoreEarned + 500);
    }
  }

  public stop(): void {
    this.active = false;
    this.shipGroup = null;
    this.planetMesh = null;
    this.thrusterFlames = [];
    this.streaks = [];
    this.asteroids = [];
    this.rings = [];
    if (this.root) {
      this.scene.remove(this.root);
      this.root = null;
    }
  }
}
