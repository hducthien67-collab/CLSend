import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Lock,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trophy,
  X,
} from 'lucide-react';
import { useLanguage, pickLang, getLocaleTag } from '../context/LanguageContext';
import { useAchievements } from '../context/AchievementContext';
import {
  ACHIEVEMENTS_APP_TITLE,
  ACHIEVEMENTS_TOTAL_COUNT,
  AchievementCategory,
  AchievementTier,
  CATEGORY_META_100,
  CATEGORY_ORDER_100,
  ResolvedAchievementItem,
  TIER_META_100,
  TIER_ORDER_100,
  computeAchievementLevel,
  getXpRequiredForNextLevel,
  resolveAchievements100,
} from '../data/achievements100';
import { AchievementMotifIcon } from './AchievementMotifIcon';
import { notifyScrolling } from '../utils/scrollPerformance';

type StatusFilter = 'all' | 'unlocked' | 'locked';
type SortMode = 'default' | 'progress' | 'xp' | 'recent';

interface AchievementsShowcaseProps {
  compact?: boolean;
  standalone?: boolean;
  initialCategory?: 'all' | AchievementCategory;
  onCategoryChange?: (category: 'all' | AchievementCategory) => void;
}

const numberFormatter = new Intl.NumberFormat('vi-VN');

function formatMetricNumber(val: number): string {
  return numberFormatter.format(val);
}

function formatUnlockDate(iso: string | null, lang: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleDateString(getLocaleTag(lang as any), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return date.toLocaleDateString('vi-VN');
  }
}

const TIER_ROMAN: Record<AchievementTier, string> = {
  bronze: 'I',
  silver: 'II',
  gold: 'III',
  platinum: 'IV',
  diamond: 'V',
};

interface AchievementCardProps {
  item: ResolvedAchievementItem;
  index: number;
  currentLang: string;
  compact?: boolean;
  onSelect: (item: ResolvedAchievementItem) => void;
}

const AchievementCard: React.FC<AchievementCardProps> = React.memo(
  ({ item, index, currentLang, compact, onSelect }) => {
    const pick = (vi: string, en: string, zh: string) => pickLang(currentLang as any, vi, en, zh);
    const tierMeta = TIER_META_100[item.tier];
    const catMeta = CATEGORY_META_100[item.category];
    const tierLabel = pickLang(currentLang as any, tierMeta.labelVi, tierMeta.labelEn, tierMeta.labelZh);
    const catLabel = pickLang(currentLang as any, catMeta.labelVi, catMeta.labelEn, catMeta.labelZh);
    const unlockDateText = formatUnlockDate(item.unlockedAt, currentLang);
    const staggerMs = Math.min(index, 12) * 18;

    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        style={{ animationDelay: `${staggerMs}ms` }}
        className={`group text-left w-full scroll-card-item achievement-card-interactive achievement-card-reveal rounded-xl border flex flex-col justify-between cursor-pointer focus-visible:outline-none ${
          compact ? 'p-3.5 gap-3' : 'p-4 gap-3.5'
        } ${
          item.isUnlocked
            ? `bg-slate-900/95 ${tierMeta.borderClass}`
            : 'bg-slate-950/75 border-slate-800/90 hover:border-slate-700'
        }`}
      >
        <div className="space-y-3 w-full">
          {/* Quiet Unboxed Typographic Metadata Line (Zero-Pill Rule) */}
          <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
            <div className="flex items-center gap-1.5 min-w-0 truncate text-slate-400">
              <span className="font-mono font-semibold text-slate-500 tabular-nums">
                #{String(item.order).padStart(3, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${item.isUnlocked ? tierMeta.textClass : 'text-slate-300'}`}>
                {TIER_ROMAN[item.tier]}. {tierLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{catLabel}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
              <span className={item.isUnlocked ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                +{formatMetricNumber(item.xp)} XP
              </span>
              {item.isUnlocked && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-emerald-400 inline-flex items-center gap-1 font-sans font-semibold">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>{unlockDateText || pick('Đã mở', 'Unlocked', '已解锁')}</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Icon Emblem + Verbatim Title & Description */}
          <div className="flex items-start gap-3">
            <div
              className={`achievement-card-emblem w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 relative ${
                item.isUnlocked
                  ? `${tierMeta.iconBgClass} badge-sheen-frame`
                  : 'bg-slate-900 border-slate-800 text-slate-500 group-hover:text-slate-300 group-hover:border-slate-700'
              }`}
            >
              <AchievementMotifIcon motif={item.iconMotif} className="w-5 h-5 relative z-10" />
              {!item.isUnlocked && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-md bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-500"
                >
                  <Lock className="w-2.5 h-2.5" />
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h3
                className={`text-[14px] sm:text-[15px] font-bold leading-snug text-balance transition-colors ${
                  item.isUnlocked ? 'text-white' : 'text-slate-100 group-hover:text-white'
                }`}
              >
                {item.title}
              </h3>
              <p className="text-[12.5px] sm:text-[13px] text-slate-400 leading-relaxed mt-1">
                {item.description}
              </p>
            </div>
          </div>
        </div>

        {/* Hairline Footer: Verbatim Requirement Hint + Tabular Progress */}
        <div className="pt-2.5 border-t border-slate-800/80 space-y-2 w-full">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-slate-400 leading-snug min-w-0">
              {item.requirementHint}
            </span>
            <span
              className={`font-mono font-semibold tabular-nums shrink-0 whitespace-nowrap ${
                item.isUnlocked ? 'text-emerald-300' : 'text-slate-300'
              }`}
            >
              {formatMetricNumber(item.current)} / {formatMetricNumber(item.target)} {item.unit}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
            <div
              className={`h-full w-full rounded-full achievement-progress-scale ${
                item.isUnlocked ? 'bg-emerald-400' : tierMeta.barClass
              }`}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, item.percent / 100))})` }}
            />
          </div>
        </div>
      </button>
    );
  }
);

export const AchievementsShowcase: React.FC<AchievementsShowcaseProps> = ({
  compact = false,
  standalone = false,
  initialCategory = 'all',
  onCategoryChange,
}) => {
  const { currentLang } = useLanguage();
  const { achievements100Progress } = useAchievements();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AchievementCategory>(initialCategory);
  const [tierFilter, setTierFilter] = useState<'all' | AchievementTier>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [showLevelCurve, setShowLevelCurve] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  useEffect(() => {
    setCategoryFilter(initialCategory);
  }, [initialCategory]);

  const handleCategorySelect = (nextCat: 'all' | AchievementCategory) => {
    setCategoryFilter(nextCat);
    onCategoryChange?.(nextCat);
  };

  const resolvedList = useMemo(
    () => resolveAchievements100(achievements100Progress),
    [achievements100Progress]
  );

  const summary = useMemo(() => {
    let unlocked = 0;
    let earnedXp = 0;
    let totalXp = 0;
    const tierCounts: Record<AchievementTier, { total: number; unlocked: number }> = {
      bronze: { total: 0, unlocked: 0 },
      silver: { total: 0, unlocked: 0 },
      gold: { total: 0, unlocked: 0 },
      platinum: { total: 0, unlocked: 0 },
      diamond: { total: 0, unlocked: 0 },
    };
    const categoryCounts: Record<AchievementCategory, { total: number; unlocked: number }> = {
      transfer: { total: 0, unlocked: 0 },
      chat: { total: 0, unlocked: 0 },
      security: { total: 0, unlocked: 0 },
      device: { total: 0, unlocked: 0 },
      support: { total: 0, unlocked: 0 },
      donate: { total: 0, unlocked: 0 },
      ban: { total: 0, unlocked: 0 },
    };

    for (const item of resolvedList) {
      totalXp += item.xp;
      categoryCounts[item.category].total += 1;
      tierCounts[item.tier].total += 1;
      if (item.isUnlocked) {
        unlocked += 1;
        earnedXp += item.xp;
        tierCounts[item.tier].unlocked += 1;
        categoryCounts[item.category].unlocked += 1;
      }
    }

    const percent = Math.round((unlocked / ACHIEVEMENTS_TOTAL_COUNT) * 100);
    const levelInfo = computeAchievementLevel(earnedXp);
    return { unlocked, earnedXp, totalXp, tierCounts, categoryCounts, percent, levelInfo };
  }, [resolvedList]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = resolvedList.filter((item) => {
      if (statusFilter === 'unlocked' && !item.isUnlocked) return false;
      if (statusFilter === 'locked' && item.isUnlocked) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (tierFilter !== 'all' && item.tier !== tierFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${item.requirementHint} ${item.unit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      if (sortMode === 'progress') {
        if (a.isUnlocked !== b.isUnlocked) return a.isUnlocked ? 1 : -1;
        if (b.percent !== a.percent) return b.percent - a.percent;
        return a.order - b.order;
      }
      if (sortMode === 'xp') {
        if (b.xp !== a.xp) return b.xp - a.xp;
        return a.order - b.order;
      }
      if (sortMode === 'recent') {
        const tA = a.unlockedAt ? new Date(a.unlockedAt).getTime() : 0;
        const tB = b.unlockedAt ? new Date(b.unlockedAt).getTime() : 0;
        if (tB !== tA) return tB - tA;
        return a.order - b.order;
      }
      return a.order - b.order;
    });
  }, [resolvedList, searchQuery, statusFilter, categoryFilter, tierFilter, sortMode]);

  const selectedIndex = useMemo(
    () => (selectedItemId ? filteredList.findIndex((i) => i.id === selectedItemId) : -1),
    [filteredList, selectedItemId]
  );

  const selectedItem = useMemo(
    () => (selectedItemId ? resolvedList.find((i) => i.id === selectedItemId) || null : null),
    [resolvedList, selectedItemId]
  );

  useEffect(() => {
    if (!selectedItemId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedItemId(null);
      } else if (e.key === 'ArrowRight' && selectedIndex >= 0 && selectedIndex < filteredList.length - 1) {
        setSelectedItemId(filteredList[selectedIndex + 1].id);
      } else if (e.key === 'ArrowLeft' && selectedIndex > 0) {
        setSelectedItemId(filteredList[selectedIndex - 1].id);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedItemId, selectedIndex, filteredList]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    tierFilter !== 'all' ||
    sortMode !== 'default';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    handleCategorySelect('all');
    setTierFilter('all');
    setSortMode('default');
  };

  const levelMeta = summary.levelInfo;
  const levelTierVisual = TIER_META_100[levelMeta.rankTier];
  const levelRankTitle = pick(levelMeta.titleVi, levelMeta.titleEn, levelMeta.titleZh);

  const previewLevels = useMemo(() => {
    const start = Math.max(1, levelMeta.level - 1);
    return Array.from({ length: 5 }, (_, idx) => {
      const lv = start + idx;
      return {
        level: lv,
        req: getXpRequiredForNextLevel(lv),
        isCurrent: lv === levelMeta.level,
      };
    });
  }, [levelMeta.level]);

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-900 relative">
      {/* Top Editorial Header + User Level & XP Progression */}
      <div
        className={`${
          compact ? 'px-4 pt-3 pb-3' : 'px-6 md:px-8 pt-6 pb-4'
        } border-b border-slate-800 space-y-3.5 shrink-0`}
      >
        <div
          className={`flex flex-col ${
            compact ? 'gap-2.5' : 'lg:flex-row lg:items-center justify-between gap-4'
          } ${!compact && !standalone ? 'pr-20' : ''}`}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight text-balance">
                {ACHIEVEMENTS_APP_TITLE}
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {pick(
                'Tích lũy XP từ 100 thành tựu để thăng cấp độ — cấp càng cao lượng XP yêu cầu càng tăng.',
                'Earn XP from 100 achievements to level up — higher levels require progressively more XP.',
                '通过 100 项成就积累经验升级，等级越高所需经验越多。'
              )}
            </p>
          </div>

          {/* Clean Tabular Summary Readout (Level + Unlocked + Total XP) */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs shrink-0">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center shrink-0 badge-sheen-frame ${levelTierVisual.iconBgClass}`}
              >
                <span className="text-[9px] uppercase font-bold leading-none opacity-80">Lv</span>
                <span className="font-mono font-extrabold text-sm leading-tight tabular-nums">
                  {levelMeta.level}
                </span>
              </div>
              <div>
                <div className={`text-[11px] font-semibold ${levelTierVisual.textClass}`}>
                  {levelRankTitle}
                </div>
                <div className="font-mono font-bold text-white text-xs tabular-nums">
                  {formatMetricNumber(levelMeta.currentLevelXp)} / {formatMetricNumber(levelMeta.xpForNextLevel)} XP
                </div>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-800 hidden sm:block" aria-hidden="true" />

            <div>
              <div className="text-[11px] text-slate-500">{pick('Đã mở khóa', 'Unlocked', '已解锁')}</div>
              <div className="font-mono font-bold text-white text-sm tabular-nums">
                {summary.unlocked} / {ACHIEVEMENTS_TOTAL_COUNT}{' '}
                <span className="text-emerald-400 font-semibold">({summary.percent}%)</span>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-800 hidden sm:block" aria-hidden="true" />

            <div>
              <div className="text-[11px] text-slate-500">{pick('Tổng kinh nghiệm', 'Total XP', '总经验值')}</div>
              <div className="font-mono font-bold text-amber-300 text-sm tabular-nums">
                {formatMetricNumber(summary.earnedXp)} / {formatMetricNumber(summary.totalXp)} XP
              </div>
            </div>
          </div>
        </div>

        {/* User Level XP Bar + Escalating Curve Toggle */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 text-slate-300 font-mono tabular-nums">
              <span className={`font-bold ${levelTierVisual.textClass}`}>
                Lv.{levelMeta.level}
              </span>
              <span aria-hidden="true" className="text-slate-600">→</span>
              <span className="text-slate-400">Lv.{levelMeta.level + 1}</span>
              <span aria-hidden="true" className="text-slate-700">·</span>
              <span className="font-sans text-slate-400">
                {pick(
                  `Còn ${formatMetricNumber(levelMeta.xpRemaining)} XP`,
                  `${formatMetricNumber(levelMeta.xpRemaining)} XP needed`,
                  `还需 ${formatMetricNumber(levelMeta.xpRemaining)} XP`
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowLevelCurve((v) => !v)}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Info className="w-3 h-3" />
              <span>{pick('Mốc XP theo cấp', 'XP curve', '升级曲线')}</span>
            </button>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden">
            <div
              className={`h-full w-full rounded-full achievement-progress-scale ${levelTierVisual.barClass}`}
              style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, levelMeta.percentToNext / 100))})` }}
            />
          </div>

          {showLevelCurve && (
            <div className="animate-fadeIn pt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 border-t border-slate-800/60">
              {previewLevels.map((step) => (
                <div
                  key={step.level}
                  className={`font-mono tabular-nums inline-flex items-center gap-1 ${
                    step.isCurrent ? 'text-emerald-300 font-bold' : 'text-slate-400'
                  }`}
                >
                  <span>Lv.{step.level}→{step.level + 1}:</span>
                  <span>{formatMetricNumber(step.req)} XP</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interactive 5-Tier Hierarchy Bar (Thanh phân cấp thành tựu) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">
              {pick('Phân cấp thành tựu', 'Achievement Tier Hierarchy', '成就阶梯分级')}
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              {pick('Đang hiển thị', 'Showing', '当前显示')} {filteredList.length} / {ACHIEVEMENTS_TOTAL_COUNT}
            </span>
          </div>

          <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setTierFilter('all')}
              className={`px-3 py-2 rounded-xl border text-left transition-all duration-200 shrink-0 cursor-pointer active:scale-[0.98] ${
                tierFilter === 'all'
                  ? 'bg-slate-800 border-emerald-500/50 text-white shadow-sm'
                  : 'bg-slate-950/70 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div className="text-[11px] font-semibold whitespace-nowrap">
                {pick('Tất cả cấp', 'All Tiers', '全部等级')}
              </div>
              <div className="font-mono text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                {summary.unlocked}/{ACHIEVEMENTS_TOTAL_COUNT}
              </div>
            </button>

            {TIER_ORDER_100.map((tierId, idx) => {
              const meta = TIER_META_100[tierId];
              const counts = summary.tierCounts[tierId];
              const isSelected = tierFilter === tierId;
              const tierPercent = counts.total > 0 ? counts.unlocked / counts.total : 0;
              const label = pick(meta.labelVi, meta.labelEn, meta.labelZh);

              return (
                <React.Fragment key={tierId}>
                  <button
                    type="button"
                    onClick={() => setTierFilter(isSelected ? 'all' : tierId)}
                    className={`flex-1 min-w-[104px] px-3 py-2 rounded-xl border text-left transition-all duration-200 cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? `bg-slate-800/95 ${meta.borderClass} shadow-md -translate-y-0.5`
                        : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`text-[11px] font-bold whitespace-nowrap ${meta.textClass}`}>
                        {TIER_ROMAN[tierId]}. {label}
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-300 tabular-nums shrink-0">
                        {counts.unlocked}/{counts.total}
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full w-full rounded-full achievement-progress-scale ${meta.barClass}`}
                        style={{ transform: `scaleX(${Math.max(0.04, tierPercent)})` }}
                      />
                    </div>
                  </button>
                  {idx < TIER_ORDER_100.length - 1 && (
                    <div className="hidden lg:flex items-center text-slate-700 shrink-0" aria-hidden="true">
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Interactive Controls: Search + Status Segment + Sort + Category Tabs */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Search Box */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick(
                  'Tìm theo tên, mô tả hoặc điều kiện mở khóa...',
                  'Search by title, description, or requirement...',
                  '按名称、描述或解锁条件搜索...'
                )}
                className="w-full h-9 pl-8 pr-8 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500/60 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label={pick('Xóa tìm kiếm', 'Clear search', '清除搜索')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Segmented Status Control */}
            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
              {(
                [
                  { id: 'all', label: pick('Tất cả', 'All', '全部') },
                  { id: 'unlocked', label: pick('Đã mở', 'Unlocked', '已解锁') },
                  { id: 'locked', label: pick('Chưa mở', 'In Progress', '进行中') },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Sort Select */}
            <div className="relative flex items-center shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label={pick('Sắp xếp thành tựu', 'Sort achievements', '排序方式')}
                className="h-9 pl-8 pr-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-emerald-500/60 cursor-pointer"
              >
                <option value="default">{pick('Thứ tự mặc định', 'Default order', '默认顺序')}</option>
                <option value="progress">{pick('Gần hoàn thành nhất', 'Closest to unlock', '最接近完成')}</option>
                <option value="xp">{pick('XP cao nhất', 'Highest XP', '最高经验值')}</option>
                <option value="recent">{pick('Đã mở gần đây', 'Recently unlocked', '最近解锁')}</option>
              </select>
            </div>
          </div>

          {/* Category Segmented Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => handleCategorySelect('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-slate-800 text-white border-slate-700 font-semibold'
                  : 'bg-slate-950/60 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {pick('Tất cả mục', 'All Categories', '全部分类')}
            </button>
            {CATEGORY_ORDER_100.map((catId) => {
              const cat = CATEGORY_META_100[catId];
              const counts = summary.categoryCounts[catId];
              const active = categoryFilter === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => handleCategorySelect(active ? 'all' : catId)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-slate-800 text-white border-slate-600 font-semibold'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span>{pick(cat.labelVi, cat.labelEn, cat.labelZh)}</span>
                  <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                    {counts.unlocked}/{counts.total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Smooth 60 FPS Scrollable Achievements Grid */}
      <div
        onScroll={(e) => notifyScrolling(e.currentTarget)}
        className={`flex-1 min-h-0 overflow-y-auto smooth-scroll-pane ${
          compact ? 'p-3.5 pb-16' : 'p-6 md:p-8'
        }`}
      >
        {filteredList.length === 0 ? (
          <div className="min-h-[240px] rounded-xl border border-dashed border-slate-800 bg-slate-950/40 flex flex-col items-center justify-center p-6 text-center gap-3">
            <Trophy className="w-8 h-8 text-slate-600" />
            <div className="space-y-1 max-w-sm">
              <p className="text-sm font-semibold text-white">
                {pick('Không tìm thấy thành tựu phù hợp', 'No matching achievements found', '未找到符合条件的成就')}
              </p>
              <p className="text-xs text-slate-400">
                {pick(
                  'Thử đổi từ khóa tìm kiếm hoặc xóa bộ lọc hạng, danh mục đang chọn.',
                  'Try adjusting your search query or clearing active tier and category filters.',
                  '尝试更换搜索关键词或清除当前的等级与分类筛选。'
                )}
              </p>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{pick('Đặt lại bộ lọc', 'Reset filters', '重置筛选')}</span>
              </button>
            )}
          </div>
        ) : (
          <div
            key={`${tierFilter}-${categoryFilter}-${statusFilter}-${sortMode}`}
            className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-2'}`}
          >
            {filteredList.map((item, idx) => (
              <AchievementCard
                key={item.id}
                item={item}
                index={idx}
                currentLang={currentLang}
                compact={compact}
                onSelect={(picked) => setSelectedItemId(picked.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Interactive Achievement Detail Inspector Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setSelectedItemId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className={`animate-achievement-modal-pop w-full max-w-lg rounded-2xl bg-slate-900 border ${
              selectedItem.isUnlocked ? TIER_META_100[selectedItem.tier].borderClass : 'border-slate-800'
            } shadow-2xl p-6 space-y-5`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 badge-sheen-frame ${
                    selectedItem.isUnlocked
                      ? TIER_META_100[selectedItem.tier].iconBgClass
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <AchievementMotifIcon motif={selectedItem.iconMotif} className="w-7 h-7 relative z-10" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>#{String(selectedItem.order).padStart(3, '0')}</span>
                    <span aria-hidden="true">·</span>
                    <span className={TIER_META_100[selectedItem.tier].textClass}>
                      {TIER_ROMAN[selectedItem.tier]}.{' '}
                      {pick(
                        TIER_META_100[selectedItem.tier].labelVi,
                        TIER_META_100[selectedItem.tier].labelEn,
                        TIER_META_100[selectedItem.tier].labelZh
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">
                      {pick(
                        CATEGORY_META_100[selectedItem.category].labelVi,
                        CATEGORY_META_100[selectedItem.category].labelEn,
                        CATEGORY_META_100[selectedItem.category].labelZh
                      )}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white leading-snug mt-0.5">
                    {selectedItem.title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
                aria-label={pick('Đóng', 'Close', '关闭')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{selectedItem.description}</p>

            <div className="space-y-2.5 pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">{selectedItem.requirementHint}</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {formatMetricNumber(selectedItem.current)} / {formatMetricNumber(selectedItem.target)}{' '}
                  {selectedItem.unit} ({selectedItem.percent}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                <div
                  className={`h-full w-full rounded-full achievement-progress-scale ${
                    selectedItem.isUnlocked ? 'bg-emerald-400' : TIER_META_100[selectedItem.tier].barClass
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, selectedItem.percent / 100))})` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-amber-300 font-semibold">
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    +{formatMetricNumber(selectedItem.xp)} XP
                  </span>
                  <span className="text-slate-500 font-sans font-normal">
                    ({Math.min(100, Math.round((selectedItem.xp / levelMeta.xpForNextLevel) * 100))}%{' '}
                    {pick(`mốc Lv.${levelMeta.level + 1}`, `of Lv.${levelMeta.level + 1}`, `Lv.${levelMeta.level + 1} 进度`)})
                  </span>
                </div>

                {selectedItem.isUnlocked ? (
                  <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {pick('Đã mở khóa', 'Unlocked', '已解锁')}
                      {selectedItem.unlockedAt ? ` · ${formatUnlockDate(selectedItem.unlockedAt, currentLang)}` : ''}
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-400 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{pick('Chưa mở khóa', 'In progress', '未解锁')}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                disabled={selectedIndex <= 0}
                onClick={() => selectedIndex > 0 && setSelectedItemId(filteredList[selectedIndex - 1].id)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{pick('Trước', 'Previous', '上一个')}</span>
              </button>

              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {selectedIndex >= 0 ? `${selectedIndex + 1} / ${filteredList.length}` : ''}
              </span>

              <button
                type="button"
                disabled={selectedIndex < 0 || selectedIndex >= filteredList.length - 1}
                onClick={() =>
                  selectedIndex >= 0 &&
                  selectedIndex < filteredList.length - 1 &&
                  setSelectedItemId(filteredList[selectedIndex + 1].id)
                }
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{pick('Tiếp', 'Next', '下一个')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
