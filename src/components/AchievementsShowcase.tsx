import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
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
  getAchievementHowToSteps,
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

const INITIAL_RENDER_BATCH = 24;
const LOAD_MORE_BATCH = 24;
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
  currentLang: string;
  compact?: boolean;
  onSelect: (item: ResolvedAchievementItem) => void;
}

const AchievementCard: React.FC<AchievementCardProps> = React.memo(
  ({ item, currentLang, compact, onSelect }) => {
    const tierMeta = TIER_META_100[item.tier];
    const catMeta = CATEGORY_META_100[item.category];
    const tierLabel = pickLang(currentLang as any, tierMeta.labelVi, tierMeta.labelEn, tierMeta.labelZh);
    const catLabel = pickLang(currentLang as any, catMeta.labelVi, catMeta.labelEn, catMeta.labelZh);

    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group text-left w-full scroll-card-item achievement-card-interactive rounded-xl border flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 transition-colors ${
          compact ? 'p-3 gap-2.5' : 'p-3.5 gap-2.5'
        } ${
          item.isUnlocked
            ? `bg-[#111827] ${tierMeta.borderClass}`
            : 'bg-[#0b101b] border-slate-800/90 hover:border-slate-700 hover:bg-[#0f1523]'
        }`}
      >
        <div className="space-y-2.5 w-full">
          {/* Unboxed Metadata Row */}
          <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
            <div className="flex items-center gap-1.5 min-w-0 truncate text-slate-400">
              <span className="font-mono font-semibold text-slate-500 tabular-nums">
                #{String(item.order).padStart(3, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold truncate ${item.isUnlocked ? tierMeta.textClass : 'text-slate-300'}`}>
                {TIER_ROMAN[item.tier]}. {tierLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{catLabel}</span>
            </div>

            <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums">
              <span className={item.isUnlocked ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                +{formatMetricNumber(item.xp)} XP
              </span>
              {item.isUnlocked && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
            </div>
          </div>

          {/* Icon + Title + Description */}
          <div className="flex items-start gap-3">
            <div
              className={`achievement-card-emblem w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 relative ${
                item.isUnlocked
                  ? tierMeta.iconBgClass
                  : 'bg-slate-900/90 border-slate-800 text-slate-500 group-hover:text-slate-300 group-hover:border-slate-700'
              }`}
            >
              <AchievementMotifIcon motif={item.iconMotif} className="w-4.5 h-4.5 relative z-10" />
              {!item.isUnlocked && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-md bg-[#0b101b] border border-slate-800 flex items-center justify-center text-slate-500"
                >
                  <Lock className="w-2.5 h-2.5" />
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h3
                className={`text-sm font-bold leading-snug line-clamp-1 transition-colors ${
                  item.isUnlocked ? 'text-white' : 'text-slate-100 group-hover:text-white'
                }`}
              >
                {item.title}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed line-clamp-2 mt-0.5">
                {item.description}
              </p>
            </div>
          </div>
        </div>

        {/* Clean Progress Footer */}
        <div className="pt-2.5 border-t border-slate-800/75 space-y-1.5 w-full">
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="text-slate-400 leading-tight truncate min-w-0">
              {item.requirementHint}
            </span>
            <span
              className={`font-mono font-semibold tabular-nums shrink-0 whitespace-nowrap ${
                item.isUnlocked ? 'text-emerald-300' : 'text-slate-300'
              }`}
            >
              {formatMetricNumber(item.current)}/{formatMetricNumber(item.target)} {item.unit}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
            <div
              className={`h-full w-full rounded-full achievement-progress-scale ${
                item.isUnlocked ? 'bg-emerald-400' : tierMeta.barClass
              }`}
              style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, item.percent / 100))})` }}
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
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_RENDER_BATCH);

  const activeMobileFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (tierFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'default' ? 1 : 0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    setVisibleCount(INITIAL_RENDER_BATCH);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [searchQuery, statusFilter, categoryFilter, tierFilter, sortMode]);

  const displayedList = useMemo(
    () => filteredList.slice(0, visibleCount),
    [filteredList, visibleCount]
  );

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    const rootEl = scrollContainerRef.current;
    if (!sentinel || !rootEl || visibleCount >= filteredList.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(filteredList.length, prev + LOAD_MORE_BATCH));
        }
      },
      { root: rootEl, rootMargin: '260px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, filteredList.length]);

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
    <div className="flex flex-col h-full min-h-0 bg-[#0c111c] relative">
      {/* Compact Header + Level Summary + Filter Toolbar */}
      <div
        className={`${
          compact ? 'px-3 pt-2.5 pb-2.5' : 'px-3 sm:px-6 pt-3 pb-2.5 sm:pt-3.5 sm:pb-3'
        } border-b border-slate-800/80 bg-[#0e1422] space-y-2.5 shrink-0`}
      >
        <div
          className={`flex flex-col ${
            compact ? 'gap-2' : 'lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3'
          } ${!compact && !standalone ? 'pr-14 sm:pr-16' : ''}`}
        >
          {/* Avoid repeating page title on mobile when rendered inside AchievementsPage */}
          <div className={`${standalone ? 'hidden sm:flex' : 'flex'} items-center gap-2 min-w-0`}>
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
              {ACHIEVEMENTS_APP_TITLE}
            </h2>
            <span className="hidden xl:inline text-xs text-slate-400 truncate">
              · {pick('Tích lũy XP từ 100 thành tựu để thăng cấp', 'Earn XP from 100 achievements', '积累经验升级')}
            </span>
          </div>

          {/* Mobile Compact Single-Line Level Strip */}
          <div className="flex sm:hidden items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl border flex flex-col items-center justify-center shrink-0 ${levelTierVisual.iconBgClass}`}
              >
                <span className="text-[7px] uppercase font-bold leading-none opacity-80">Lv</span>
                <span className="font-mono font-extrabold text-[11px] leading-tight tabular-nums">
                  {levelMeta.level}
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                  <span className={levelTierVisual.textClass}>{levelRankTitle}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-emerald-400">
                    {summary.unlocked}/{ACHIEVEMENTS_TOTAL_COUNT}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums truncate">
                  {formatMetricNumber(summary.earnedXp)} XP ({summary.percent}%)
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowLevelCurve((v) => !v)}
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300 hover:text-emerald-300 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5 text-emerald-400" />
              <span>{pick('Mốc XP', 'XP curve', '升级')}</span>
            </button>
          </div>

          {/* Desktop/Tablet Tabular Summary Strip */}
          <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-2 text-xs shrink-0">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl border flex flex-col items-center justify-center shrink-0 ${levelTierVisual.iconBgClass}`}
              >
                <span className="text-[8px] uppercase font-bold leading-none opacity-80">Lv</span>
                <span className="font-mono font-extrabold text-xs leading-tight tabular-nums">
                  {levelMeta.level}
                </span>
              </div>
              <div>
                <div className={`text-[11px] font-semibold leading-tight ${levelTierVisual.textClass}`}>
                  {levelRankTitle}
                </div>
                <div className="font-mono font-bold text-white text-xs leading-tight tabular-nums">
                  {formatMetricNumber(levelMeta.currentLevelXp)}/{formatMetricNumber(levelMeta.xpForNextLevel)} XP
                </div>
              </div>
            </div>

            <div className="h-5 w-px bg-slate-800" aria-hidden="true" />

            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-400">{pick('Đã mở:', 'Unlocked:', '已解锁：')}</span>
              <span className="font-mono font-bold text-white text-xs tabular-nums">
                {summary.unlocked}/{ACHIEVEMENTS_TOTAL_COUNT}{' '}
                <span className="text-emerald-400 font-semibold">({summary.percent}%)</span>
              </span>
            </div>

            <div className="h-5 w-px bg-slate-800" aria-hidden="true" />

            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-400">{pick('Tổng XP:', 'Total XP:', '总经验：')}</span>
              <span className="font-mono font-bold text-amber-300 text-xs tabular-nums">
                {formatMetricNumber(summary.earnedXp)}/{formatMetricNumber(summary.totalXp)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowLevelCurve((v) => !v)}
              className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-emerald-300 hover:bg-slate-800/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5" />
              <span>{pick('Mốc XP', 'XP curve', '升级曲线')}</span>
            </button>
          </div>
        </div>

        {/* XP Track */}
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden">
            <div
              className={`h-full w-full rounded-full achievement-progress-scale ${levelTierVisual.barClass}`}
              style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, levelMeta.percentToNext / 100))})` }}
            />
          </div>

          {showLevelCurve && (
            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span className="font-mono text-emerald-300 font-semibold tabular-nums">
                Lv.{levelMeta.level} → Lv.{levelMeta.level + 1}:{' '}
                {pick(
                  `Còn ${formatMetricNumber(levelMeta.xpRemaining)} XP`,
                  `${formatMetricNumber(levelMeta.xpRemaining)} XP left`,
                  `还需 ${formatMetricNumber(levelMeta.xpRemaining)} XP`
                )}
              </span>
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

        {/* Desktop 5-Tier Filter Strip (on mobile moved inside collapsible Filter drawer to save space) */}
        <div className="hidden sm:flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setTierFilter('all')}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-left transition-colors shrink-0 cursor-pointer flex items-center gap-2 ${
              tierFilter === 'all'
                ? 'bg-slate-800 border-emerald-500/50 text-white'
                : 'bg-[#090d16] border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            <span className="text-xs font-semibold whitespace-nowrap">
              {pick('Tất cả cấp', 'All Tiers', '全部等级')}
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {summary.unlocked}/{ACHIEVEMENTS_TOTAL_COUNT}
            </span>
          </button>

          {TIER_ORDER_100.map((tierId) => {
            const meta = TIER_META_100[tierId];
            const counts = summary.tierCounts[tierId];
            const isSelected = tierFilter === tierId;
            const tierPercent = counts.total > 0 ? counts.unlocked / counts.total : 0;
            const label = pick(meta.labelVi, meta.labelEn, meta.labelZh);

            return (
              <button
                key={tierId}
                type="button"
                onClick={() => setTierFilter(isSelected ? 'all' : tierId)}
                className={`flex-1 min-w-[104px] min-h-[38px] px-3 py-1.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                  isSelected
                    ? `bg-slate-800/95 ${meta.borderClass}`
                    : 'bg-[#090d16] border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/70'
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
                    className={`h-full w-full rounded-full ${meta.barClass}`}
                    style={{ transform: `scaleX(${Math.max(0.04, tierPercent)})`, transformOrigin: 'left center' }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Search + Mobile Filter Toggle + Category Tabs */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick(
                  'Tìm thành tựu...',
                  'Search achievements...',
                  '搜索成就...'
                )}
                className="w-full min-h-[38px] pl-8.5 pr-8 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500/60 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label={pick('Xóa tìm kiếm', 'Clear search', '清除搜索')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile: Collapsible Status/Tier/Sort Drawer Toggle */}
            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className={`sm:hidden min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                showMobileFilters || activeMobileFilterCount > 0
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45'
                  : 'bg-slate-950 text-slate-300 border-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{pick('Lọc', 'Filter', '筛选')}</span>
              {activeMobileFilterCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums">({activeMobileFilterCount})</span>
              )}
            </button>

            {/* Desktop Inline Status + Sort */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <div className="flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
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
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative flex items-center shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label={pick('Sắp xếp thành tựu', 'Sort achievements', '排序方式')}
                  className="min-h-[38px] pl-8 pr-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-emerald-500/60 cursor-pointer"
                >
                  <option value="default">{pick('Mặc định', 'Default order', '默认顺序')}</option>
                  <option value="progress">{pick('Gần hoàn thành', 'Closest to unlock', '最接近完成')}</option>
                  <option value="xp">{pick('XP cao nhất', 'Highest XP', '最高经验值')}</option>
                  <option value="recent">{pick('Mở gần đây', 'Recently unlocked', '最近解锁')}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Mobile Collapsible Filter Drawer */}
          {showMobileFilters && (
            <div className="sm:hidden p-2.5 rounded-xl bg-[#090d16] border border-slate-800 space-y-2">
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                {(
                  [
                    { id: 'all', label: pick('Tất cả', 'All', '全部') },
                    { id: 'unlocked', label: pick('Đã mở', 'Unlocked', '已解锁') },
                    { id: 'locked', label: pick('Chưa mở', 'Locked', '未解锁') },
                  ] as { id: StatusFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`min-h-[34px] px-2 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value as 'all' | AchievementTier)}
                  className="min-h-[36px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-200 outline-none"
                >
                  <option value="all">{pick('Mọi cấp bậc', 'All tiers', '全部等级')}</option>
                  {TIER_ORDER_100.map((tierId) => {
                    const meta = TIER_META_100[tierId];
                    return (
                      <option key={tierId} value={tierId}>
                        {TIER_ROMAN[tierId]}. {pick(meta.labelVi, meta.labelEn, meta.labelZh)}
                      </option>
                    );
                  })}
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="min-h-[36px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-200 outline-none"
                >
                  <option value="default">{pick('Mặc định', 'Default', '默认')}</option>
                  <option value="progress">{pick('Gần xong nhất', 'Progress', '进度')}</option>
                  <option value="xp">{pick('XP cao nhất', 'Top XP', '经验')}</option>
                  <option value="recent">{pick('Mở gần đây', 'Recent', '最近')}</option>
                </select>
              </div>
            </div>
          )}

          {/* Clean Single-Row Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleCategorySelect('all')}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                categoryFilter === 'all'
                  ? 'bg-slate-800 text-white border-slate-700 font-semibold'
                  : 'bg-[#090d16] border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {pick('Tất cả', 'All', '全部')} ({filteredList.length})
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
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-slate-800 text-white border-slate-600 font-semibold'
                      : 'bg-[#090d16] border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span>{pick(cat.labelVi, cat.labelEn, cat.labelZh)}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums hidden sm:inline">
                    {counts.unlocked}/{counts.total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable Achievement Grid */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => notifyScrolling(e.currentTarget)}
        className={`flex-1 min-h-0 overflow-y-auto smooth-scroll-pane ${
          compact ? 'p-3.5 pb-16' : 'p-4 sm:p-5'
        }`}
      >
        {filteredList.length === 0 ? (
          <div className="min-h-[240px] rounded-2xl border border-dashed border-slate-800 bg-[#090d16] flex flex-col items-center justify-center p-6 text-center gap-3">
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
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{pick('Đặt lại bộ lọc', 'Reset filters', '重置筛选')}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              className={`grid gap-3 ${
                compact
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              }`}
            >
              {displayedList.map((item) => (
                <AchievementCard
                  key={item.id}
                  item={item}
                  currentLang={currentLang}
                  compact={compact}
                  onSelect={(picked) => setSelectedItemId(picked.id)}
                />
              ))}
            </div>

            {visibleCount < filteredList.length && (
              <div ref={loadMoreSentinelRef} className="pt-4 pb-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(filteredList.length, prev + LOAD_MORE_BATCH))}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  {pick(
                    `Hiển thị thêm (${filteredList.length - visibleCount} còn lại)`,
                    `Show more (${filteredList.length - visibleCount} remaining)`,
                    `显示更多（剩余 ${filteredList.length - visibleCount} 项）`
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Achievement Detail Inspector Modal — Bottom-sheet on Mobile */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setSelectedItemId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className={`animate-achievement-modal-pop w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-[#101624] border-t sm:border ${
              selectedItem.isUnlocked ? TIER_META_100[selectedItem.tier].borderClass : 'border-slate-800'
            } shadow-2xl p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 max-h-[90dvh] overflow-y-auto`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 badge-sheen-frame ${
                    selectedItem.isUnlocked
                      ? TIER_META_100[selectedItem.tier].iconBgClass
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <AchievementMotifIcon motif={selectedItem.iconMotif} className="w-6 h-6 relative z-10" />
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
                className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label={pick('Đóng', 'Close', '关闭')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{selectedItem.description}</p>

            {/* Step-by-Step How To Complete */}
            <div className="rounded-xl bg-[#090d16] border border-slate-800/90 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>{pick('Cách hoàn thành', 'How to complete', '达成方法')}</span>
              </div>
              <ol className="space-y-1.5 text-xs text-slate-300 list-decimal list-inside">
                {getAchievementHowToSteps(selectedItem, currentLang).map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">{selectedItem.requirementHint}</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {formatMetricNumber(selectedItem.current)} / {formatMetricNumber(selectedItem.target)}{' '}
                  {selectedItem.unit} ({selectedItem.percent}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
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
                  <span>+{formatMetricNumber(selectedItem.xp)} XP</span>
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
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
