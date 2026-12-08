export type MonsterKind = 'lv3' | 'lv5' | 'boss_lv10';

export interface MonsterTierStats {
  kind: MonsterKind;
  name: string;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  xpReward: number;
  scale: number;
  aggroRange: number;
  leashRange: number;
  attackRange: number;
  hitReach: number;
  moveSpeed: number;
  bodyRadius: number;
  hpBarHeight: number;
}

export const MONSTER_TIER_STATS: Record<MonsterKind, MonsterTierStats> = {
  lv3: {
    kind: 'lv3',
    name: 'Gryphon Scout',
    level: 3,
    maxHp: 135,
    atk: 11,
    def: 4,
    xpReward: 45,
    scale: 1.06,
    aggroRange: 15.5,
    leashRange: 25,
    attackRange: 2.15,
    hitReach: 2.55,
    moveSpeed: 4.5,
    bodyRadius: 0.56,
    hpBarHeight: 2.38,
  },
  lv5: {
    kind: 'lv5',
    name: 'Demon Gargoyle',
    level: 5,
    maxHp: 240,
    atk: 19,
    def: 8,
    xpReward: 85,
    scale: 1.18,
    aggroRange: 17.5,
    leashRange: 27,
    attackRange: 2.3,
    hitReach: 2.75,
    moveSpeed: 4.85,
    bodyRadius: 0.62,
    hpBarHeight: 2.65,
  },
  boss_lv10: {
    kind: 'boss_lv10',
    name: 'Abyssal Archfiend',
    level: 10,
    maxHp: 1850,
    atk: 38,
    def: 16,
    xpReward: 520,
    scale: 2.45,
    aggroRange: 26,
    leashRange: 44,
    attackRange: 4.35,
    hitReach: 5.4,
    moveSpeed: 5.25,
    bodyRadius: 1.32,
    hpBarHeight: 5.45,
  },
};

export interface PlayerCombatStats {
  level: number;
  exp: number;
  expToNext: number;
  maxHp: number;
  atk: number;
  def: number;
  critChance: number;
  critMultiplier: number;
}

export function getXpRequiredForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return Math.round(100 * Math.pow(lv, 1.38));
}

export function computePlayerStats(
  level: number,
  exp: number,
  armorEquipped: boolean,
  isTransformed: boolean,
  weaponMode: 'sword' | 'bow',
): PlayerCombatStats {
  const lv = Math.max(1, level);
  const maxHp = 100 + (lv - 1) * 24 + (isTransformed ? 40 : 0);

  // Base ATK grows every level; armor/blade, bow & Seraphic form multiply cleanly
  const baseAtk = 20 + (lv - 1) * 5;
  const equipmentMult = isTransformed ? 1.42 : armorEquipped ? 1.18 : 0.95;
  const weaponMult = weaponMode === 'bow' ? 1.04 : 1.08;
  const atk = Math.round(baseAtk * equipmentMult * weaponMult);

  const baseDef = 5 + (lv - 1) * 2;
  const def = baseDef + (armorEquipped ? 6 : 0) + (isTransformed ? 8 : 0);

  const critChance = Math.min(0.48, 0.12 + (lv - 1) * 0.015 + (isTransformed ? 0.1 : 0));
  const critMultiplier = isTransformed ? 1.75 : 1.55;

  return {
    level: lv,
    exp,
    expToNext: getXpRequiredForLevel(lv),
    maxHp,
    atk,
    def,
    critChance,
    critMultiplier,
  };
}

export interface DamageResult {
  damage: number;
  isCrit: boolean;
}

/**
 * Computes player -> monster damage using player ATK, skill ratio,
 * level difference scaling, target DEF mitigation, and critical hits.
 */
export function calculatePlayerDamage(
  playerStats: PlayerCombatStats,
  skillPowerRatio: number,
  targetLevel: number,
  targetDef: number,
): DamageResult {
  const levelDiff = playerStats.level - targetLevel;
  const levelFactor = Math.max(0.74, Math.min(1.48, 1 + levelDiff * 0.045));
  const defMitigation = 100 / (100 + targetDef * 3.0);
  const isCrit = Math.random() < playerStats.critChance;
  const critFactor = isCrit ? playerStats.critMultiplier : 1.0;
  const variance = 0.94 + Math.random() * 0.12;

  const raw = playerStats.atk * skillPowerRatio * levelFactor * defMitigation * critFactor * variance;
  return {
    damage: Math.max(1, Math.round(raw)),
    isCrit,
  };
}

/**
 * Computes monster -> player damage using monster ATK, attack multiplier,
 * level gap scaling, and player DEF mitigation.
 */
export function calculateMonsterDamage(
  monsterAtk: number,
  monsterLevel: number,
  attackMult: number,
  playerStats: PlayerCombatStats,
): number {
  const levelDiff = monsterLevel - playerStats.level;
  const levelFactor = Math.max(0.68, Math.min(1.42, 1 + levelDiff * 0.04));
  const defMitigation = 100 / (100 + playerStats.def * 3.2);
  const variance = 0.93 + Math.random() * 0.14;
  return Math.max(2, Math.round(monsterAtk * attackMult * levelFactor * defMitigation * variance));
}
