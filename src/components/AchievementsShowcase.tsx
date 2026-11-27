import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lock, RotateCcw, Search, SlidersHorizontal, Trophy, X } from 'lucide-react';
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

interface AchievementCardProps {
  item: ResolvedAchievementItem;
  currentLang: string;
  compact?: boolean;
}

const AchievementCard: React.FC<AchievementCardProps> = React.memo(({ item, currentLang, compact }) => {
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang as any, vi, en, zh);
  const tierMeta = TIER_META_100[item.tier];
  const catMeta = CATEGORY_META_100[item.category];
  const tierLabel = pickLang(currentLang as any, tierMeta.labelVi, tierMeta.labelEn, tierMeta.labelZh);
  const catLabel = pickLang(currentLang as any, catMeta.labelVi, catMeta.labelEn, catMeta.labelZh);
  const unlockDateText = formatUnlockDate(item.unlockedAt, currentLang);

  return (
    <article
      className={`scroll-card-item rounded-xl border transition-colors flex flex-col justify-between ${
        compact ? 'p-3.5 gap-3' : 'p-4 gap-3.5'
      } ${
        item.isUnlocked
          ? `bg-slate-900/90 ${tierMeta.borderClass}`
          : 'bg-slate-950/75 border-slate-800/90 hover:border-slate-700/90'
      }`}
    >
      <div className="space-y-3">
        {/* Quiet Unboxed Typographic Metadata Line (Zero-Pill Rule) */}
        <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
          <div className="flex items-center gap-1.5 min-w-0 truncate text-slate-400">
            <span className="font-mono font-semibold text-slate-500 tabular-nums">
              #{String(item.order).padStart(3, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${item.isUnlocked ? tierMeta.textClass : 'text-slate-300'}`}>
              {tierLabel}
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
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 relative ${
              item.isUnlocked
                ? tierMeta.iconBgClass
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
          >
            <AchievementMotifIcon motif={item.iconMotif} className="w-5 h-5" />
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
              className={`text-[14px] sm:text-[15px] font-bold leading-snug text-balance ${
                item.isUnlocked ? 'text-white' : 'text-slate-100'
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
      <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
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
            className={`h-full rounded-full ${item.isUnlocked ? 'bg-emerald-400' : tierMeta.barClass}`}
            style={{ width: `${item.percent}%` }}
          />
        </div>
      </div>
    </article>
  );
});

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
    const tierUnlocked: Record<AchievementTier, number> = {
      bronze: 0,
      silver: 0,
      gold: 0,
      platinum: 0,
      diamond: 0,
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
      if (item.isUnlocked) {
        unlocked += 1;
        earnedXp += item.xp;
        tierUnlocked[item.tier] += 1;
        categoryCounts[item.category].unlocked += 1;
      }
    }

    const percent = Math.round((unlocked / ACHIEVEMENTS_TOTAL_COUNT) * 100);
    return { unlocked, earnedXp, totalXp, tierUnlocked, categoryCounts, percent };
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

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-900">
      {/* Top Editorial Header + Tabular Metrics Strip */}
      <div className={`${compact ? 'px-4 pt-3 pb-3' : 'px-6 md:px-8 pt-6 pb-4'} border-b border-slate-800 space-y-4 shrink-0`}>
        <div className={`flex flex-col ${compact ? 'gap-2.5' : 'lg:flex-row lg:items-end justify-between gap-4'} ${!compact && !standalone ? 'pr-20' : ''}`}>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight text-balance">
                {ACHIEVEMENTS_APP_TITLE}
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {pick(
                'Theo dõi toàn bộ 100 cột mốc sử dụng, bảo mật, đa thiết bị và đóng góp trên ClSend.',
                'Track all 100 milestones across transfers, security, multi-device sync, and community support.',
                '追踪 ClSend 全站 100 项传输、安全、多端协同与社区成就里程碑。'
              )}
            </p>
          </div>

          {/* Clean Tabular Summary Readout (No nested cards or pill capsules) */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs shrink-0">
            <div>
              <div className="text-[11px] text-slate-500">{pick('Đã mở khóa', 'Unlocked', '已解锁')}</div>
              <div className="font-mono font-bold text-white text-sm tabular-nums">
                {summary.unlocked} / {ACHIEVEMENTS_TOTAL_COUNT}{' '}
                <span className="text-emerald-400 font-semibold">({summary.percent}%)</span>
              </div>
            </div>
            <div className="h-6 w-px bg-slate-800 hidden sm:block" aria-hidden="true" />
            <div>
              <div className="text-[11px] text-slate-500">{pick('Điểm kinh nghiệm', 'Total XP', '经验值')}</div>
              <div className="font-mono font-bold text-amber-300 text-sm tabular-nums">
                {formatMetricNumber(summary.earnedXp)} / {formatMetricNumber(summary.totalXp)} XP
              </div>
            </div>
          </div>
        </div>

        {/* Overall Progress Track + Tier Breakdown Line */}
        <div className="space-y-2">
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-400"
              style={{ width: `${summary.percent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
              {TIER_ORDER_100.map((tierId, index) => {
                const meta = TIER_META_100[tierId];
                const label = pick(meta.labelVi, meta.labelEn, meta.labelZh);
                return (
                  <React.Fragment key={tierId}>
                    {index > 0 && <span aria-hidden="true" className="text-slate-700">·</span>}
                    <button
                      type="button"
                      onClick={() => setTierFilter(tierFilter === tierId ? 'all' : tierId)}
                      className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        tierFilter === tierId
                          ? `${meta.textClass} font-bold underline underline-offset-4`
                          : 'hover:text-slate-200'
                      }`}
                    >
                      <span className={meta.textClass}>{label}</span>
                      <span>{summary.tierUnlocked[tierId]}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            <span className="font-mono tabular-nums text-slate-500">
              {pick('Đang hiển thị', 'Showing', '当前显示')} {filteredList.length} / {ACHIEVEMENTS_TOTAL_COUNT}
            </span>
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
          <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-2'}`}>
            {filteredList.map((item) => (
              <AchievementCard
                key={item.id}
                item={item}
                currentLang={currentLang}
                compact={compact}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
