/** Original Tidewatch Syndicate gameplay catalog. Design-space pixels, seconds and DP. */
const w = (type, count, at, interval, route = 0) => ({ type, count, at, interval, route });
const path = (id, points) => ({ id, points });
const obstacle = (id, x, y, width, height) => ({ id, x, y, width, height });
export const WORLD = { width: 960, height: 540, unitSpacing: 7, edgeClearance: 5 };
export const OPERATORS = {
  anchor: {
    id: 'anchor', name: 'Breakwater', role: 'Guard', description: 'Close-range heavy strikes. Holds under the Harbormaw’s pulse.',
    cost: 10, range: 139, radius: 18, damage: 37, attackInterval: .72, hp: 150, maxCopies: 3,
    color: '#e9a96f', starterOwned: true, portrait: 'assets/operators/anchor-portrait-d4442cc6f284.webp', asset: 'assets/operators/anchor-chibi-b929bca98f73.webp'
  },
  beacon: {
    id: 'beacon', name: 'Far Lantern', role: 'Sharpshooter', description: 'Long reach and high single-target damage. Fragile under direct fire.',
    cost: 12, range: 222, radius: 16, damage: 57, attackInterval: 1.14, hp: 80, maxCopies: 3,
    color: '#86d5ff', starterOwned: true, portrait: 'assets/operators/beacon-portrait-61013621a528.webp', asset: 'assets/operators/beacon-chibi-e4d3d16fbbce.webp',
    skill: { id: 'keelmark', name: 'Keelmark', description: 'For 5 seconds, precision fire deals 45% more damage.',
      chargeTime: 9, duration: 5, damageMultiplier: 1.45 }
  },
  weaver: {
    id: 'weaver', name: 'Thread Ferry', role: 'Controller', description: 'Splashes damage and slows crowds inside the impact circle.',
    cost: 13, range: 171, radius: 17, damage: 20, attackInterval: 1.22, hp: 105, maxCopies: 3,
    splash: 59, slowFactor: .57, slowTime: .92, color: '#bf9cff', starterOwned: true, portrait: 'assets/operators/weaver-portrait-60048a508ba0.webp', asset: 'assets/operators/weaver-chibi-c1daa4482216.webp'
  }
};
export const ENEMIES = {
  drifter: { id: 'drifter', name: 'Silt Skulk', hp: 74, speed: 74, radius: 13, leak: 1, bounty: .45, color: '#dc8a72', asset: 'assets/slice/enemy-drifter.webp' },
  runner: { id: 'runner', name: 'Cinder Skipper', hp: 52, speed: 126, radius: 11, leak: 1, bounty: .4, color: '#ffd071', asset: 'assets/slice/enemy-runner.webp' },
  brute: { id: 'brute', name: 'Bilge Bulwark', hp: 202, speed: 48, radius: 20, leak: 2, bounty: 1.05, color: '#d87ba8', asset: 'assets/slice/enemy-brute.webp' },
  boss: { id: 'boss', name: 'Harbormaw', hp: 1180, speed: 41, radius: 31, leak: 0, defeatOnEscape: true, bounty: 3.0, color: '#f45b62', asset: 'assets/slice/enemy-boss.webp' }
};
export const DIFFICULTIES = {
  standard: {
    id: 'standard', name: 'Standard', description: 'Room to learn the routes. A steady supply stream.',
    startDp: 24, maxDp: 45, dpRate: 2.1, maxIntegrity: 12, unitCap: 8, breakDp: 5,
    healthScale: 1, speedScale: 1, leakScale: 1, pulseScale: 1
  },
  veteran: {
    id: 'veteran', name: 'Veteran', description: 'Tougher enemies, stricter resources and heavier boss pulses.',
    startDp: 23, maxDp: 40, dpRate: 1.86, maxIntegrity: 9, unitCap: 7, breakDp: 4,
    healthScale: 1.26, speedScale: 1.10, leakScale: 1.15, pulseScale: 1.22
  }
};
export const MAPS = {
  harbor: {
    id: 'harbor', name: 'Lantern Quay', description: 'Hold a long quay around two exposed turns and mooring platforms.',
    asset: 'assets/slice/map-harbor.webp', trackWidth: 49,
    paths: [path('main', [[-22,126],[226,126],[258,141],[357,252],[389,270],[575,270],[608,286],[715,390],[750,406],[982,406]])],
    obstacles: [
      obstacle('dry-cranes', 95, 212, 87, 65), obstacle('cargo-stacks', 607, 74, 113, 76),
      obstacle('mooring-pool', 242, 390, 116, 83), obstacle('supply-yard', 813, 190, 92, 76)
    ],
    base: { x: 919, y: 406 }, waveCount: 4,
    waves: [
      [w('drifter', 7, .5, .81), w('runner', 3, 3.3, .62)],
      [w('drifter', 8, .4, .68), w('runner', 6, 1.8, .52), w('brute', 2, 3.2, 2.4)],
      [w('drifter', 10, .35, .59), w('runner', 6, .85, .61), w('brute', 4, 1.7, 1.75)],
      [w('runner', 7, .4, .59), w('drifter', 7, .5, .73), w('brute', 3, 1.9, 2.05), w('boss', 1, 3.5, 0)]
    ]
  },
  split_docks: {
    id: 'split_docks', name: 'Twin Sluices', description: 'Two approaches meet at the middle causeway. Guard the merge or cover both inlets.',
    asset: 'assets/slice/map-split-docks.webp', trackWidth: 46,
    paths: [
      path('upper', [[-22,110],[202,110],[240,123],[373,244],[400,260],[646,260],[677,272],[744,324],[777,335],[982,335]]),
      path('lower', [[-22,430],[202,430],[240,415],[373,279],[400,260],[646,260],[677,272],[744,324],[777,335],[982,335]])
    ],
    obstacles: [
      obstacle('intake-pool', 124, 234, 112, 74), obstacle('sluice-works', 475, 97, 102, 50),
      obstacle('stacked-rafts', 664, 436, 138, 59), obstacle('south-lock', 814, 104, 91, 88)
    ],
    base: { x: 919, y: 335 }, waveCount: 4,
    waves: [
      [w('drifter', 8, .42, .74, 'alternate'), w('runner', 3, 2.6, .79, 1)],
      [w('drifter', 8, .4, .69, 'alternate'), w('runner', 7, 1.35, .58, 'alternate'), w('brute', 2, 2.1, 2.5, 'alternate')],
      [w('drifter', 10, .32, .58, 'alternate'), w('runner', 8, .64, .53, 'alternate'), w('brute', 4, 1.65, 1.75, 'alternate')],
      [w('runner', 8, .38, .56, 'alternate'), w('drifter', 8, .48, .65, 'alternate'), w('brute', 4, 1.44, 1.76, 'alternate'), w('boss', 1, 3.33, 0, 1)]
    ]
  }
};
