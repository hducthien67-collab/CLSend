import rawAchievementsJson from './clsendAchievements100.json';

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export type AchievementCategory =
  | 'transfer'
  | 'chat'
  | 'security'
  | 'device'
  | 'support'
  | 'donate'
  | 'ban';

export type AchievementActionKey =
  | 'send_file'
  | 'large_file'
  | 'secure_room'
  | 'qr_sync'
  | 'speed_boost'
  | 'daily_streak'
  | 'web_support'
  | 'donate_web'
  | 'ban_troll';

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  requirementHint: string;
  tier: AchievementTier;
  category: AchievementCategory;
  iconMotif: string;
  current: number;
  target: number;
  unit: string;
  xp: number;
  stepIncrement: number;
  unlockedAt: string | null;
  isMasterMeta?: boolean;
}

export interface AchievementProgressOverride {
  current: number;
  unlockedAt: string | null;
}

export interface ResolvedAchievementItem extends AchievementItem {
  order: number;
  isUnlocked: boolean;
  percent: number;
}

interface RawAchievementsFile {
  app: string;
  total: number;
  achievements: AchievementItem[];
  actions: Record<AchievementActionKey, Record<string, number>>;
}

const typedData = rawAchievementsJson as RawAchievementsFile;

export const ACHIEVEMENTS_APP_TITLE = typedData.app;
export const ACHIEVEMENTS_TOTAL_COUNT = typedData.total;
export const ACHIEVEMENTS_100: AchievementItem[] = typedData.achievements;
export const ACHIEVEMENT_ACTIONS_100: Record<AchievementActionKey, Record<string, number>> = typedData.actions;

export interface TierVisualMeta {
  id: AchievementTier;
  labelVi: string;
  labelEn: string;
  labelZh: string;
  accentHex: string;
  textClass: string;
  borderClass: string;
  iconBgClass: string;
  barClass: string;
}

export const TIER_ORDER_100: AchievementTier[] = ['bronze', 'silver', 'gold', 'platinum', 'diamond'];

export const TIER_META_100: Record<AchievementTier, TierVisualMeta> = {
  bronze: {
    id: 'bronze',
    labelVi: 'Đồng',
    labelEn: 'Bronze',
    labelZh: '青铜',
    accentHex: '#d97706',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-500/35',
    iconBgClass: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
    barClass: 'bg-amber-400',
  },
  silver: {
    id: 'silver',
    labelVi: 'Bạc',
    labelEn: 'Silver',
    labelZh: '白银',
    accentHex: '#94a3b8',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/40',
    iconBgClass: 'bg-slate-400/10 border-slate-400/30 text-slate-200',
    barClass: 'bg-slate-300',
  },
  gold: {
    id: 'gold',
    labelVi: 'Vàng',
    labelEn: 'Gold',
    labelZh: '黄金',
    accentHex: '#facc15',
    textClass: 'text-yellow-300',
    borderClass: 'border-yellow-400/40',
    iconBgClass: 'bg-yellow-400/10 border-yellow-400/35 text-yellow-300',
    barClass: 'bg-yellow-400',
  },
  platinum: {
    id: 'platinum',
    labelVi: 'Bạch Kim',
    labelEn: 'Platinum',
    labelZh: '铂金',
    accentHex: '#38bdf8',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/40',
    iconBgClass: 'bg-sky-400/10 border-sky-400/35 text-sky-300',
    barClass: 'bg-sky-400',
  },
  diamond: {
    id: 'diamond',
    labelVi: 'Kim Cương',
    labelEn: 'Diamond',
    labelZh: '钻石',
    accentHex: '#34d399',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/45',
    iconBgClass: 'bg-emerald-400/12 border-emerald-400/40 text-emerald-300',
    barClass: 'bg-emerald-400',
  },
};

export interface CategoryVisualMeta {
  id: AchievementCategory;
  labelVi: string;
  labelEn: string;
  labelZh: string;
}

export const CATEGORY_ORDER_100: AchievementCategory[] = [
  'transfer',
  'chat',
  'security',
  'device',
  'support',
  'donate',
  'ban',
];

export const CATEGORY_META_100: Record<AchievementCategory, CategoryVisualMeta> = {
  transfer: {
    id: 'transfer',
    labelVi: 'Truyền tệp',
    labelEn: 'Transfers',
    labelZh: '文件传输',
  },
  chat: {
    id: 'chat',
    labelVi: 'Phòng chat',
    labelEn: 'Chat Rooms',
    labelZh: '聊天室',
  },
  security: {
    id: 'security',
    labelVi: 'Bảo mật',
    labelEn: 'Security',
    labelZh: '安全隐私',
  },
  device: {
    id: 'device',
    labelVi: 'Thiết bị',
    labelEn: 'Devices',
    labelZh: '多端协同',
  },
  support: {
    id: 'support',
    labelVi: 'Hỗ trợ web',
    labelEn: 'Community',
    labelZh: '社区支持',
  },
  donate: {
    id: 'donate',
    labelVi: 'Ủng hộ',
    labelEn: 'Support & VIP',
    labelZh: '赞赏支持',
  },
  ban: {
    id: 'ban',
    labelVi: 'Kỷ luật & Giải oan',
    labelEn: 'Moderation',
    labelZh: '风控记录',
  },
};

export function resolveAchievements100(
  overrides?: Record<string, AchievementProgressOverride> | null
): ResolvedAchievementItem[] {
  const safeOverrides = overrides || {};

  // First pass: resolve all non-meta achievements
  let unlockedNonMetaCount = 0;
  const resolvedBase = ACHIEVEMENTS_100.map((item, idx) => {
    const ov = safeOverrides[item.id];
    const current = Math.max(Number(item.current || 0), Number(ov?.current || 0));
    const unlockedAt = ov?.unlockedAt || item.unlockedAt || null;
    const isUnlocked = Boolean(unlockedAt) || current >= item.target;
    if (!item.isMasterMeta && isUnlocked) {
      unlockedNonMetaCount++;
    }
    const percent = item.target > 0 ? Math.min(100, Math.round((current / item.target) * 100)) : 0;
    return {
      ...item,
      order: idx + 1,
      current,
      unlockedAt,
      isUnlocked,
      percent,
    };
  });

  // Second pass: update master meta achievement ("omniscient-master")
  return resolvedBase.map((item) => {
    if (!item.isMasterMeta) return item;
    const current = Math.max(item.current, unlockedNonMetaCount);
    const isUnlocked = Boolean(item.unlockedAt) || current >= item.target;
    const percent = item.target > 0 ? Math.min(100, Math.round((current / item.target) * 100)) : 0;
    return {
      ...item,
      current,
      isUnlocked,
      unlockedAt: isUnlocked ? (item.unlockedAt || new Date().toISOString()) : null,
      percent,
    };
  });
}
