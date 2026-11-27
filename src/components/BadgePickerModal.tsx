import React, { useMemo, useState } from 'react';
import { X, Check, Lock, Award, RotateCcw, Sparkles, Shield } from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { AchievementStats } from '../types';
import {
  BADGE_DIFFICULTY_META,
  BadgeDifficulty,
  PROFILE_BADGES,
  ProfileBadgeDef,
  getBadgeDescription,
  getBadgeLabel,
  getBadgeMission,
  getBadgeProgress,
  getBadgeTierLabel,
} from '../utils/badges';

interface BadgePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  equippedBadgeId?: string | null;
  isDev: boolean;
  isWebAdmin?: boolean;
  isVerified?: boolean;
  unlockedBadgeIds?: string[];
  achievementStats?: AchievementStats | null;
  onSelectBadge: (badge: ProfileBadgeDef | null) => void;
}

const TIER_ORDER: BadgeDifficulty[] = ['exclusive', 'common', 'rare', 'epic', 'legendary'];

export const BadgePickerModal: React.FC<BadgePickerModalProps> = ({
  isOpen,
  onClose,
  equippedBadgeId,
  isDev,
  isWebAdmin = false,
  isVerified = false,
  unlockedBadgeIds = [],
  achievementStats = null,
  onSelectBadge,
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const [tierFilter, setTierFilter] = useState<'all' | BadgeDifficulty>('all');

  const evalCtx = useMemo(
    () => ({
      isDev,
      isWebAdmin,
      isVerified,
      unlockedBadgeIds,
      stats: achievementStats,
    }),
    [isDev, isWebAdmin, isVerified, unlockedBadgeIds, achievementStats]
  );

  const badgeEntries = useMemo(() => {
    return PROFILE_BADGES.map((badge) => ({
      badge,
      progress: getBadgeProgress(badge, evalCtx),
    }));
  }, [evalCtx]);

  const unlockedTotal = useMemo(
    () => badgeEntries.filter((e) => e.progress.unlocked).length,
    [badgeEntries]
  );

  const completionPct = Math.round((unlockedTotal / PROFILE_BADGES.length) * 100);

  const filteredEntries = useMemo(() => {
    if (tierFilter === 'all') return badgeEntries;
    return badgeEntries.filter((e) => e.badge.difficulty === tierFilter);
  }, [badgeEntries, tierFilter]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-5xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/80 flex flex-col gap-3.5 shrink-0">
          <div className="flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="badge-sheen-frame w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                <Award className="w-5 h-5 relative z-[1]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-lg font-extrabold text-white truncate">
                    {pick('Bảng Thành Tựu & Huy Hiệu', 'Achievements & Badge Vault', '成就与徽章图鉴')}
                  </h3>
                  <span className="text-xs font-mono font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-md tabular-nums">
                    {unlockedTotal} / {PROFILE_BADGES.length}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {pick(
                    'Hoàn thành nhiệm vụ để mở khóa huy hiệu theo từng cấp độ khó và trang bị cạnh tên bạn.',
                    'Complete missions across difficulty tiers to unlock badges and display them beside your name.',
                    '完成不同难度的挑战任务以解锁徽章并装备到名字旁。'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {equippedBadgeId && (
                <button
                  type="button"
                  onClick={() => onSelectBadge(null)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{pick('Gỡ huy hiệu', 'Unequip', '卸下')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label={pick('Đóng', 'Close', '关闭')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Overall Progress Bar + Tier Filter Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setTierFilter('all')}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                  tierFilter === 'all'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {pick('Tất cả', 'All', '全部')} ({PROFILE_BADGES.length})
              </button>
              {TIER_ORDER.map((tierId) => {
                const meta = BADGE_DIFFICULTY_META[tierId];
                const countInTier = badgeEntries.filter((e) => e.badge.difficulty === tierId).length;
                const active = tierFilter === tierId;
                return (
                  <button
                    key={tierId}
                    type="button"
                    onClick={() => setTierFilter(tierId)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? `${meta.surfaceTint} ${meta.borderColor} ${meta.textColor}`
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {getBadgeTierLabel(tierId, currentLang)} ({countInTier})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 shrink-0 min-w-[210px]">
              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-400 transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono font-bold text-slate-300 tabular-nums whitespace-nowrap">
                {completionPct}% {pick('hoàn thành', 'complete', '已完成')}
              </span>
            </div>
          </div>
        </div>

        {/* Wide Multi-Column Game Showcase Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredEntries.map(({ badge, progress }) => {
            const label = getBadgeLabel(badge, currentLang);
            const desc = getBadgeDescription(badge, currentLang);
            const mission = getBadgeMission(badge, currentLang);
            const tierMeta = BADGE_DIFFICULTY_META[badge.difficulty];
            const tierLabel = getBadgeTierLabel(badge.difficulty, currentLang);
            const isEquipped = equippedBadgeId === badge.id;
            const isLocked = !progress.unlocked;

            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                  isEquipped
                    ? 'bg-emerald-500/10 border-emerald-500/55'
                    : isLocked
                    ? 'bg-slate-950/55 border-slate-800/80'
                    : `bg-slate-950/85 ${tierMeta.borderColor} hover:bg-slate-950`
                }`}
              >
                <div className="space-y-3">
                  {/* Top Meta Row: Order + Tier Difficulty */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                      #{String(badge.order).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${tierMeta.surfaceTint} ${tierMeta.borderColor} ${tierMeta.textColor}`}
                      >
                        {tierLabel}
                      </span>
                      {isEquipped && (
                        <span className="text-[10px] font-bold text-emerald-300 inline-flex items-center gap-0.5 whitespace-nowrap">
                          <Check className="w-3 h-3" />
                          {pick('Đang dùng', 'Active', '使用中')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Emblem + Badge Tag + Description */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 relative ${
                        isLocked
                          ? 'bg-slate-900 border-slate-800 opacity-55 grayscale'
                          : `badge-sheen-frame ${badge.pillBg} ${badge.pillBorder}`
                      }`}
                      style={
                        isLocked
                          ? undefined
                          : { boxShadow: `0 0 20px -6px ${badge.accentHex}70` }
                      }
                    >
                      {badge.renderIcon('w-7 h-7 relative z-[1]')}
                      {isLocked && (
                        <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400">
                          <Lock className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-bold ${
                            isLocked
                              ? 'bg-slate-900 border-slate-800 text-slate-300'
                              : `${badge.pillBg} ${badge.pillBorder} ${badge.pillText}`
                          }`}
                        >
                          <span className={isLocked ? 'opacity-60' : 'badge-sheen-frame w-3.5 h-3.5 rounded inline-flex items-center justify-center'}>
                            {badge.renderIcon('w-3 h-3 shrink-0 relative z-[1]')}
                          </span>
                          <span>{label}</span>
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-400 leading-snug">{desc}</p>
                    </div>
                  </div>

                  {/* Mission & Progress Section */}
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800/90 p-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2 text-[11px]">
                      <span className="text-slate-300 font-medium leading-snug">
                        {badge.isWebAdminOnly ? (
                          <Shield className="w-3 h-3 inline mr-1 text-emerald-400" />
                        ) : (
                          <Sparkles className="w-3 h-3 inline mr-1 text-amber-400" />
                        )}
                        {mission}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          progress.unlocked ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {progress.current}/{progress.target}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progress.percent}%`,
                          backgroundColor: progress.unlocked ? '#34d399' : tierMeta.accentHex,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) return;
                    if (isEquipped) {
                      onSelectBadge(null);
                    } else {
                      onSelectBadge(badge);
                    }
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    isLocked
                      ? 'bg-slate-900 text-slate-400 border border-slate-800 cursor-not-allowed'
                      : isEquipped
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 cursor-pointer'
                  }`}
                >
                  {isLocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {badge.isDevOnly
                          ? pick('Chưa mở · Tài khoản DEV', 'Locked · DEV Only', '未解锁 · 仅限 DEV')
                          : badge.isWebAdminOnly
                          ? pick('Chưa mở · Chờ Owner cấp', 'Locked · Owner Grant', '未解锁 · 需站长授权')
                          : pick('Chưa mở khóa ({cur}/{tgt})', 'Locked ({cur}/{tgt})', '未解锁 ({cur}/{tgt})')
                              .replace('{cur}', String(progress.current))
                              .replace('{tgt}', String(progress.target))}
                      </span>
                    </>
                  ) : isEquipped ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                      <span>{pick('Đang trang bị (Nhấn để gỡ)', 'Equipped (Tap to remove)', '已装备（点击卸下）')}</span>
                    </>
                  ) : (
                    <span>{pick('Trang bị huy hiệu này', 'Equip this badge', '装备此徽章')}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
