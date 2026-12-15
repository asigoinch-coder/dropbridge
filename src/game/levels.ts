import type { CityDef, PlanetId } from './campaign';
import type {
  BarrelReward,
  GateSpec,
  LevelDefinition,
  LevelEvent,
  TrapSpec,
  WeaponKind
} from './types';

function weaponReward(weapon: WeaponKind, label: string): BarrelReward {
  return { kind: 'weapon', weapon, label };
}

function squadReward(amount: number): BarrelReward {
  return { kind: 'squad', amount, label: `+${amount} MARINES` };
}

export function getZoneRunnerLevel(
  globalZoneNumber: number,
  zone: CityDef,
  zoneLevel = 1,
  planetId: PlanetId = 'valkar'
): LevelDefinition {
  const totalDistance = Math.max(200, zone.runnerDistance + 24);
  const scrollSpeed = zone.runnerSpeed;

  if (globalZoneNumber === 1 && planetId === 'valkar') {
    return {
      level: 1,
      totalDistance: 205,
      scrollSpeed,
      events: [
        {
          atDistance: 12,
          type: 'barrelRow',
          barrels: [
            { x: -1.4, hp: 24, reward: weaponReward('moto', 'MOTO INTERCEPTORA') },
            { x: 2.0, hp: 36, reward: weaponReward('shotgun', 'ESCOPETA IÓNICA') }
          ]
        },
        {
          atDistance: 32,
          type: 'enemyWave',
          groups: [
            { x: -1.6, count: 2, hp: 10, spread: 1.4 },
            { x: 1.8, count: 2, hp: 10, spread: 1.4 }
          ]
        },
        {
          atDistance: 45,
          type: 'trapRow',
          traps: [{ kind: 'laserBar', x: 0, width: 3.8, damage: 2 }]
        },
        {
          atDistance: 56,
          type: 'gatePair',
          left: { op: 'add', value: 5 },
          right: { op: 'sub', value: 3, shootable: true }
        },
        {
          atDistance: 80,
          type: 'barrelRow',
          barrels: [
            { x: -2.0, hp: 90, reward: squadReward(5) },
            { x: 1.9, hp: 110, reward: weaponReward('twin', 'DOBLE PULSO') }
          ]
        },
        {
          atDistance: 92,
          type: 'trapRow',
          traps: [{ kind: 'mineCluster', x: 0, width: 2.8, damage: 2 }]
        },
        {
          atDistance: 102,
          type: 'enemyWave',
          groups: [{ x: 0, count: 8, hp: 18, spread: 2.3 }]
        },
        {
          atDistance: 122,
          type: 'gatePair',
          left: { op: 'mul', value: 2 },
          right: { op: 'add', value: 6 }
        },
        {
          atDistance: 138,
          type: 'enemyWave',
          groups: [
            { x: -1.9, count: 5, hp: 22, spread: 1.4 },
            { x: 1.9, count: 5, hp: 22, spread: 1.4 }
          ]
        }
      ]
    };
  }

  const scale = 1 + (globalZoneNumber - 1) * 0.088 + (zoneLevel - 1) * 0.22;
  const enemyScale = 1 + (globalZoneNumber - 1) * 0.068 + (zoneLevel - 1) * 0.20;
  const events: LevelEvent[] = [];

  const weaponPool: Array<{ weapon: WeaponKind; label: string }> = [
    { weapon: 'twin', label: 'DOBLE PULSO' },
    { weapon: 'shotgun', label: 'ESCOPETA IÓNICA' },
    { weapon: 'moto', label: 'MOTO INTERCEPTORA' },
    { weapon: 'minigun', label: 'CAÑÓN ROTATIVO' },
    { weapon: 'laser', label: 'LÁSER DE PLASMA' }
  ];

  // Alternate opening lanes so players must read lanes instead of blindly holding left
  const openLeft = globalZoneNumber % 2 === 0;
  const openWeapon = weaponPool[globalZoneNumber % weaponPool.length];
  events.push({
    atDistance: 12,
    type: 'barrelRow',
    barrels: [
      {
        x: openLeft ? -1.65 : 1.65,
        hp: Math.round(48 * scale),
        reward: weaponReward(openWeapon.weapon, openWeapon.label)
      },
      {
        x: openLeft ? 1.75 : -1.75,
        hp: Math.round(72 * scale),
        reward: squadReward(5)
      }
    ]
  });
  const openPosGate: GateSpec = { op: 'add', value: 4 + Math.min(5, globalZoneNumber) };
  const openNegGate: GateSpec = { op: 'sub', value: 3, shootable: true };
  events.push({
    atDistance: 27,
    type: 'gatePair',
    left: openLeft ? openPosGate : openNegGate,
    right: openLeft ? openNegGate : openPosGate
  });

  let d = 46;
  let step = 0;
  // End procedural waves ~68m early so the final wave reaches the player cleanly before the horizon transition
  while (d < totalDistance - 68) {
    const mod = step % 4;
    if (mod === 0) {
      const cnt = Math.min(14, 6 + Math.floor((globalZoneNumber + zoneLevel + step) * 0.65));
      const hp = Math.round((46 + Math.min(8, step) * 10) * enemyScale);
      events.push({
        atDistance: d,
        type: 'enemyWave',
        groups:
          step % 2 === 0
            ? [{ x: 0, count: cnt + 2, hp, spread: 1.8 }]
            : [
                { x: -1.9, count: cnt, hp, spread: 1.5 },
                { x: 1.9, count: cnt, hp, spread: 1.5 }
              ]
      });
    } else if (mod === 1) {
      const laneSide = (step + globalZoneNumber) % 2 === 0 ? -1 : 1;
      const trapDamage = 2 + Math.floor((globalZoneNumber + zoneLevel) * 0.25);
      const trapIdx = Math.floor(step / 4) + globalZoneNumber;
      const pattern = trapIdx % 4;
      let traps: TrapSpec[];

      if (planetId === 'kryos') {
        traps =
          pattern === 0
            ? [
                {
                  kind: 'swingingAxe',
                  x: 0,
                  width: 5.8,
                  speedX: 2.35 + Math.min(0.85, zoneLevel * 0.15),
                  damage: trapDamage
                }
              ]
            : pattern === 1
              ? zoneLevel >= 2
                ? [
                    { kind: 'cryoField', x: 0, width: 3.4, damage: trapDamage },
                    { kind: 'mineCluster', x: laneSide * 2.25, width: 2.0, damage: trapDamage }
                  ]
                : [{ kind: 'cryoField', x: 0, width: 3.6, damage: trapDamage }]
              : pattern === 2
                ? [
                    {
                      kind: 'swingingAxe',
                      x: laneSide * 0.6,
                      width: 5.2,
                      speedX: 2.65,
                      damage: trapDamage
                    },
                    { kind: 'cryoField', x: -laneSide * 2.1, width: 2.4, damage: trapDamage }
                  ]
                : [
                    {
                      kind: 'swingingAxe',
                      x: 0,
                      width: 6.0,
                      speedX: 2.85,
                      damage: trapDamage
                    }
                  ];
      } else if (planetId === 'pyros') {
        traps =
          pattern === 0
            ? [{ kind: 'lavaPit', x: 0, width: 3.9, damage: trapDamage }]
            : pattern === 1
              ? [
                  { kind: 'lavaVent', x: -1.5, width: 2.4, damage: trapDamage },
                  { kind: 'lavaVent', x: 1.5, width: 2.4, damage: trapDamage }
                ]
              : pattern === 2
                ? [
                    { kind: 'lavaPit', x: laneSide * 1.45, width: 3.6, damage: trapDamage },
                    { kind: 'mineCluster', x: -laneSide * 2.25, width: 1.9, damage: trapDamage }
                  ]
                : [{ kind: 'lavaPit', x: -laneSide * 1.25, width: 4.1, damage: trapDamage }];
      } else if (planetId === 'nexo') {
        traps =
          pattern === 0
            ? [
                {
                  kind: 'spinningLaser',
                  x: laneSide * 1.35,
                  width: 3.4,
                  speedX: 1.8 + Math.min(0.9, zoneLevel * 0.16),
                  damage: trapDamage
                }
              ]
            : pattern === 1
              ? [
                  {
                    kind: 'spinningLaser',
                    x: 0,
                    width: 3.1,
                    speedX: 1.9 + Math.min(0.7, zoneLevel * 0.14),
                    damage: trapDamage
                  }
                ]
              : pattern === 2
                ? [
                    {
                      kind: 'plasmaArc',
                      x: laneSide * 1.4,
                      width: 2.9,
                      speedX: 2.4,
                      rangeX: 1.4,
                      damage: trapDamage
                    },
                    { kind: 'mineCluster', x: -laneSide * 2.1, width: 1.8, damage: trapDamage }
                  ]
                : [
                    {
                      kind: 'spinningLaser',
                      x: -laneSide * 1.55,
                      width: 2.75,
                      speedX: -1.9,
                      damage: trapDamage
                    },
                    { kind: 'mineCluster', x: laneSide * 2.45, width: 1.45, damage: trapDamage }
                  ];
      } else {
        traps =
          pattern === 0
            ? [{ kind: 'laserBar', x: 0, width: 4.1, damage: trapDamage }]
            : pattern === 1
              ? zoneLevel >= 2
                ? [
                    {
                      kind: 'sawBlade',
                      x: 0,
                      width: 2.4,
                      speedX: 2.5 + Math.min(1.8, globalZoneNumber * 0.1),
                      rangeX: 2.7,
                      damage: trapDamage
                    },
                    {
                      kind: 'mineCluster',
                      x: laneSide * 2.1,
                      width: 2.0,
                      damage: trapDamage
                    }
                  ]
                : [
                    {
                      kind: 'sawBlade',
                      x: 0,
                      width: 2.5,
                      speedX: 2.5 + Math.min(1.8, globalZoneNumber * 0.1),
                      rangeX: 2.7,
                      damage: trapDamage
                    }
                  ]
              : pattern === 2
                ? [
                    { kind: 'mineCluster', x: 0, width: 2.7, damage: trapDamage },
                    { kind: 'mineCluster', x: laneSide * 2.35, width: 2.0, damage: trapDamage }
                  ]
                : [{ kind: 'laserBar', x: laneSide * 1.15, width: 4.0, damage: trapDamage }];
      }
      events.push({
        atDistance: d,
        type: 'trapRow',
        traps
      });
    } else if (mod === 2) {
      const positive: GateSpec =
        zoneLevel <= 2 && step % 8 === 2
          ? { op: 'mul', value: 2 }
          : { op: 'add', value: 4 + Math.min(6, Math.floor((globalZoneNumber + zoneLevel) * 0.5)) };
      const useDiv = (zoneLevel >= 3 || globalZoneNumber >= 6) && Math.floor(step / 4) % 2 === 1;
      const negative: GateSpec = useDiv
        ? { op: 'div', value: 2, shootable: true }
        : {
            op: 'sub',
            value: 5 + Math.min(9, Math.floor((globalZoneNumber + zoneLevel) * 0.7)),
            shootable: true
          };
      const leftFirst = (step + globalZoneNumber) % 2 === 0;
      events.push({
        atDistance: d,
        type: 'gatePair',
        left: leftFirst ? positive : negative,
        right: leftFirst ? negative : positive
      });
    } else {
      const wA = weaponPool[(step + globalZoneNumber + 1) % weaponPool.length];
      const wB = weaponPool[(step + globalZoneNumber + 3) % weaponPool.length];
      const baseHp = Math.round((78 + step * 30) * scale);
      const rewardSide = (step + globalZoneNumber) % 2 === 0 ? -2.05 : 2.05;
      events.push({
        atDistance: d,
        type: 'barrelRow',
        barrels:
          step % 2 === 1
            ? [
                { x: 0, hp: Math.round(140 * scale), reward: squadReward(3) },
                { x: rewardSide, hp: Math.round(baseHp * 1.1), reward: weaponReward(wA.weapon, wA.label) }
              ]
            : [
                { x: -1.8, hp: baseHp, reward: weaponReward(wA.weapon, wA.label) },
                {
                  x: 1.8,
                  hp: Math.round(baseHp * 1.3),
                  reward: squadReward(5 + Math.min(8, globalZoneNumber))
                }
              ]
      });
      void wB;
    }
    d += 24;
    step++;
  }

  return {
    level: globalZoneNumber,
    totalDistance,
    scrollSpeed,
    events
  };
}
