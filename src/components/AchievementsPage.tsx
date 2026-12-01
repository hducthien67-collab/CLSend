import React from 'react';
import { ArrowLeft, ExternalLink, Trophy } from 'lucide-react';
import { CloudSendLogo } from './CloudSendLogo';
import { SilkFabricBackground } from './SilkFabricBackground';
import { AchievementsShowcase } from './AchievementsShowcase';
import { ACHIEVEMENTS_APP_TITLE, ACHIEVEMENTS_TOTAL_COUNT, AchievementCategory } from '../data/achievements100';
import { useAchievements } from '../context/AchievementContext';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { openSafeExternalTab } from '../utils/fileDownload';

interface AchievementsPageProps {
  onBack: () => void;
  initialCategory?: 'all' | AchievementCategory;
  onCategoryChange?: (category: 'all' | AchievementCategory) => void;
}

export const AchievementsPage: React.FC<AchievementsPageProps> = ({
  onBack,
  initialCategory = 'all',
  onCategoryChange,
}) => {
  const { currentLang } = useLanguage();
  const { unlocked100Count, achievementLevel } = useAchievements();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);

  const externalHref =
    initialCategory && initialCategory !== 'all'
      ? `/?page=achievements/${initialCategory}`
      : '/?page=achievements';

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#070b13] text-slate-100 overflow-hidden relative selection:bg-emerald-500 selection:text-slate-950">
      <SilkFabricBackground
        className="fixed inset-0 pointer-events-none -z-10"
        intensity="subtle"
        showParticles={false}
        showGrid={true}
      />

      {/* Sticky Editorial Standalone Header */}
      <header className="shrink-0 sticky top-0 z-20 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pick('Quay lại ứng dụng', 'Back to App', '返回应用')}</span>
            <span className="sm:hidden">{pick('Quay lại', 'Back', '返回')}</span>
          </button>

          <div className="h-5 w-px bg-slate-800 shrink-0" aria-hidden="true" />

          <div className="flex items-center gap-2 min-w-0">
            <CloudSendLogo className="w-7 h-7 rounded-xl shrink-0" size={28} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-bold text-xs sm:text-sm text-white truncate">{ACHIEVEMENTS_APP_TITLE}</span>
              </div>
              <p className="text-[10.5px] text-slate-400 font-mono tabular-nums truncate">
                Lv.{achievementLevel.level} · {unlocked100Count}/{ACHIEVEMENTS_TOTAL_COUNT}{' '}
                {pick('đã mở khóa', 'unlocked', '已解锁')}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openSafeExternalTab(externalHref)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{pick('Mở tab mới', 'Open in new tab', '在新标签页打开')}</span>
        </button>
      </header>

      {/* Main Dedicated 100 Achievements View (Full Width) */}
      <main className="flex-1 min-h-0 w-full max-w-none flex flex-col overflow-hidden sm:px-3 sm:py-3">
        <div className="flex-1 min-h-0 sm:rounded-2xl sm:border sm:border-slate-800 overflow-hidden shadow-2xl bg-slate-900">
          <AchievementsShowcase
            standalone
            initialCategory={initialCategory}
            onCategoryChange={onCategoryChange}
          />
        </div>
      </main>
    </div>
  );
};
