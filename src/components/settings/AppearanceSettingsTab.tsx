import React from 'react';
import {
  AlertCircle,
  Award,
  Camera,
  ChevronRight,
  Image as ImageIcon,
  Palette,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { LanguageCode } from '../../context/LanguageContext';
import { AVATAR_COLORS } from '../../utils/device';
import { PROFILE_BADGES, resolveEffectiveBadge, UserBadgeTag } from '../../utils/badges';
import { ProfileMediaTarget } from '../../utils/profileMedia';

export type SettingsDropZone = 'avatar' | 'banner' | 'avatar-card' | 'banner-card' | null;

interface AppearanceSettingsTabProps {
  mediaError: string | null;
  editDisplayName: string;
  onChangeDisplayName: (val: string) => void;
  avatarColor: string;
  onChangeAvatarColor: (col: string) => void;
  customAvatarUrl?: string;
  onClearAvatarUrl: () => void;
  customBannerUrl?: string;
  onClearBannerUrl: () => void;
  customBadgeText: string;
  onChangeCustomBadgeText: (val: string) => void;
  customBio: string;
  onChangeCustomBio: (val: string) => void;
  displayName: string;
  displayUsername: string;
  equippedBadgeId: string | null;
  isDev: boolean;
  isWebAdmin: boolean;
  unlockedBadgeIds: string[];
  currentLang: LanguageCode;
  activeDropZone: SettingsDropZone;
  setActiveDropZone: React.Dispatch<React.SetStateAction<SettingsDropZone>>;
  isDraggingOverSettings: boolean;
  setIsDraggingOverSettings: React.Dispatch<React.SetStateAction<boolean>>;
  isUploadingMedia: ProfileMediaTarget | null;
  avatarFileInputRef: React.RefObject<HTMLInputElement | null>;
  bannerFileInputRef: React.RefObject<HTMLInputElement | null>;
  onAvatarFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBannerFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onProfileMediaFile: (file: File, target: ProfileMediaTarget) => Promise<void>;
  onOpenBadgePicker: () => void;
  pick: (vi: string, en: string, zh: string) => string;
}

export const AppearanceSettingsTab: React.FC<AppearanceSettingsTabProps> = ({
  mediaError,
  editDisplayName,
  onChangeDisplayName,
  avatarColor,
  onChangeAvatarColor,
  customAvatarUrl,
  onClearAvatarUrl,
  customBannerUrl,
  onClearBannerUrl,
  customBadgeText,
  onChangeCustomBadgeText,
  customBio,
  onChangeCustomBio,
  displayName,
  displayUsername,
  equippedBadgeId,
  isDev,
  isWebAdmin,
  unlockedBadgeIds,
  currentLang,
  activeDropZone,
  setActiveDropZone,
  isDraggingOverSettings,
  setIsDraggingOverSettings,
  isUploadingMedia,
  avatarFileInputRef,
  bannerFileInputRef,
  onAvatarFileUpload,
  onBannerFileUpload,
  onProfileMediaFile,
  onOpenBadgePicker,
  pick,
}) => {
  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-emerald-400" />
            <span>{pick('Cài đặt Hồ sơ & Giao diện', 'Profile & Appearance Settings', '个人资料与外观设置')}</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {pick(
              'Hỗ trợ ảnh tĩnh (PNG, JPG, WebP, SVG) và ảnh GIF động. Kéo thả ảnh trực tiếp vào khung Ảnh Đại Diện hoặc Ảnh Bìa.',
              'Supports static images (PNG, JPG, WebP, SVG) and animated GIFs. Drag & drop directly onto the Avatar or Banner frame.',
              '支持静态图片（PNG、JPG、WebP、SVG）和动态 GIF。可直接将图片拖放到头像框或横幅框中。'
            )}
          </p>
        </div>
      </div>

      {mediaError && (
        <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{mediaError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Cột trái: Form chỉnh sửa */}
        <div className="md:col-span-7 space-y-3.5">
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2">
            <label className="block text-xs font-bold text-white">{pick('Tên hiển thị', 'Display Name', '显示名称')}</label>
            <input
              type="text"
              maxLength={32}
              value={editDisplayName}
              onChange={(e) => onChangeDisplayName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
            />
          </div>

          {/* Khung Ảnh Đại Diện (hỗ trợ kéo thả + GIF) */}
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingOverSettings(true);
              setActiveDropZone('avatar-card');
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (activeDropZone !== 'avatar-card') setActiveDropZone('avatar-card');
            }}
            onDragLeave={(e) => {
              e.stopPropagation();
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setActiveDropZone((prev) => (prev === 'avatar-card' ? null : prev));
              }
            }}
            onDrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingOverSettings(false);
              setActiveDropZone(null);
              const droppedFile = e.dataTransfer?.files?.[0];
              if (droppedFile) {
                await onProfileMediaFile(droppedFile, 'avatar');
              }
            }}
            className={`rounded-xl p-4 space-y-2.5 border transition-all ${
              activeDropZone === 'avatar-card'
                ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-400/40'
                : isDraggingOverSettings
                ? 'bg-slate-950/80 border-dashed border-emerald-500/50'
                : 'bg-slate-950/60 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-white">{pick('Ảnh Đại Diện (Avatar)', 'Avatar Image', '头像图片')}</span>
                <p className="text-[10px] text-slate-400">
                  {activeDropZone === 'avatar-card'
                    ? pick('Thả ảnh / GIF vào đây để đổi Avatar', 'Drop image / GIF here for Avatar', '松开以更换头像')
                    : pick('Kéo thả ảnh hoặc GIF vào đây · PNG, JPG, WebP, GIF', 'Drag & drop image or GIF here · PNG, JPG, WebP, GIF', '拖放图片或 GIF 到此 · PNG, JPG, WebP, GIF')}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  type="file"
                  ref={avatarFileInputRef}
                  onChange={onAvatarFileUpload}
                  accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  disabled={isUploadingMedia === 'avatar'}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isUploadingMedia === 'avatar' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                  <span>{isUploadingMedia === 'avatar' ? pick('Đang tải...', 'Uploading...', '上传中...') : pick('Tải ảnh', 'Upload image', '上传头像')}</span>
                </button>
                {customAvatarUrl && (
                  <button
                    type="button"
                    onClick={onClearAvatarUrl}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    {pick('Xóa', 'Remove', '移除')}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] text-slate-400">{pick('Màu nhanh:', 'Quick colors:', '快捷颜色：')}</span>
              {AVATAR_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onChangeAvatarColor(col)}
                  className={`w-6 h-6 rounded-md transition-all cursor-pointer ${avatarColor === col ? 'ring-2 ring-white scale-110' : 'opacity-70'}`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>

          {/* Khung Ảnh Bìa Thẻ (hỗ trợ kéo thả + GIF) */}
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingOverSettings(true);
              setActiveDropZone('banner-card');
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (activeDropZone !== 'banner-card') setActiveDropZone('banner-card');
            }}
            onDragLeave={(e) => {
              e.stopPropagation();
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setActiveDropZone((prev) => (prev === 'banner-card' ? null : prev));
              }
            }}
            onDrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingOverSettings(false);
              setActiveDropZone(null);
              const droppedFile = e.dataTransfer?.files?.[0];
              if (droppedFile) {
                await onProfileMediaFile(droppedFile, 'banner');
              }
            }}
            className={`rounded-xl p-4 space-y-2 border transition-all ${
              activeDropZone === 'banner-card'
                ? 'bg-sky-500/15 border-sky-400 ring-2 ring-sky-400/40'
                : isDraggingOverSettings
                ? 'bg-slate-950/80 border-dashed border-sky-500/50'
                : 'bg-slate-950/60 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-white">{pick('Ảnh Bìa Thẻ (Banner)', 'Profile Banner Image', '个人资料横幅')}</span>
                <p className="text-[10px] text-slate-400">
                  {activeDropZone === 'banner-card'
                    ? pick('Thả ảnh / GIF vào đây để đổi Ảnh Bìa', 'Drop image / GIF here for Banner', '松开以更换横幅')
                    : pick('Kéo thả ảnh hoặc GIF vào đây · Hỗ trợ ảnh bìa GIF động', 'Drag & drop image or GIF here · Supports animated GIF banners', '拖放图片或 GIF 到此 · 支持动态 GIF 横幅')}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  type="file"
                  ref={bannerFileInputRef}
                  onChange={onBannerFileUpload}
                  accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => bannerFileInputRef.current?.click()}
                  disabled={isUploadingMedia === 'banner'}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 text-sky-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isUploadingMedia === 'banner' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                  <span>{isUploadingMedia === 'banner' ? pick('Đang tải...', 'Uploading...', '上传中...') : pick('Tải ảnh bìa', 'Upload banner', '上传横幅')}</span>
                </button>
                {customBannerUrl && (
                  <button
                    type="button"
                    onClick={onClearBannerUrl}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    {pick('Xóa', 'Remove', '移除')}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="min-w-0">
                <span className="block text-xs font-bold text-white">
                  {pick(
                    `Huy hiệu thành tựu (${unlockedBadgeIds.length}/${PROFILE_BADGES.length} đã mở)`,
                    `Achievement Badges (${unlockedBadgeIds.length}/${PROFILE_BADGES.length} unlocked)`,
                    `成就徽章（已解锁 ${unlockedBadgeIds.length}/${PROFILE_BADGES.length}）`
                  )}
                </span>
                <span className="block text-[10px] text-slate-400">
                  {pick(
                    'Mở khóa theo nhiệm vụ & cấp độ khó · Hiển thị cạnh tên bạn',
                    'Unlock by missions & difficulty tiers · Shown beside your name',
                    '按任务与难度解锁 · 展示在您的名字旁'
                  )}
                </span>
              </div>

              <button
                type="button"
                id="open-badge-picker-btn"
                onClick={onOpenBadgePicker}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{pick('Huy hiệu', 'Badges', '徽章')}</span>
                <span className="text-[10px] font-mono text-amber-300/90 tabular-nums">
                  {unlockedBadgeIds.length}/{PROFILE_BADGES.length}
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-75" />
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400 shrink-0">
                {pick('Đang trang bị:', 'Equipped:', '当前装备：')}
              </span>
              {resolveEffectiveBadge({ equippedBadgeId, isDev, isWebAdmin }) ? (
                <UserBadgeTag badgeId={equippedBadgeId} isDev={isDev} isWebAdmin={isWebAdmin} lang={currentLang} />
              ) : (
                <span className="text-[11px] text-slate-500 italic">
                  {pick('Chưa chọn huy hiệu', 'None selected', '暂未选择徽章')}
                </span>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                {pick('Danh hiệu phụ trên ảnh bìa', 'Banner Tagline', '横幅标签文本')}
              </label>
              <input
                type="text"
                value={customBadgeText}
                onChange={(e) => onChangeCustomBadgeText(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">{pick('Tiểu sử', 'Bio', '个人简介')}</label>
              <textarea
                rows={2}
                value={customBio}
                onChange={(e) => onChangeCustomBio(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white resize-none"
              />
            </div>
          </div>
        </div>

        {/* Cột phải: Xem trước thẻ Profile Discord style */}
        <div className="md:col-span-5 flex flex-col">
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3 h-full">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold text-slate-300">
                {pick('Xem Trước & Kéo Thả Trực Tiếp', 'Live Preview & Direct Drop', '实时预览与直接拖放')}
              </span>
              <span className="text-[10px] text-emerald-400/90 font-semibold">
                JPG · PNG · WebP · GIF
              </span>
            </div>

            <div className="my-auto py-1 space-y-2.5">
              <div className="w-full bg-[#1e1f22] text-slate-100 rounded-2xl shadow-xl border border-slate-800 overflow-hidden relative">
                {/* FRAME ẢNH BÌA */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => bannerFileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      bannerFileInputRef.current?.click();
                    }
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(true);
                    setActiveDropZone('banner');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (activeDropZone !== 'banner') setActiveDropZone('banner');
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setActiveDropZone((prev) => (prev === 'banner' ? null : prev));
                    }
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(false);
                    setActiveDropZone(null);
                    const droppedFile = e.dataTransfer?.files?.[0];
                    if (droppedFile) {
                      await onProfileMediaFile(droppedFile, 'banner');
                    }
                  }}
                  title={pick('Bấm hoặc kéo thả ảnh / GIF vào khung này để đổi Ảnh Bìa', 'Click or drop an image / GIF here to change Banner', '点击或拖放图片 / GIF 到此框更换横幅')}
                  className={`h-28 w-full relative overflow-hidden cursor-pointer group z-10 transition-all ${
                    activeDropZone === 'banner'
                      ? 'ring-2 ring-inset ring-sky-400'
                      : isDraggingOverSettings && activeDropZone !== 'avatar'
                      ? 'ring-2 ring-inset ring-dashed ring-sky-400/60'
                      : ''
                  }`}
                  style={{ background: 'linear-gradient(to right, #059669, #0d9488)' }}
                >
                  {customBannerUrl && (
                    <img
                      src={customBannerUrl}
                      alt={pick('Ảnh bìa hồ sơ', 'Profile banner', '个人横幅')}
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  )}

                  <span className="absolute top-2 left-2 z-10 px-2 py-0.5 bg-black/55 backdrop-blur-xs rounded-full text-[9.5px] text-amber-300 font-bold pointer-events-none">
                    {customBadgeText || 'ClSend'}
                  </span>

                  <div
                    className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 transition-opacity pointer-events-none ${
                      activeDropZone === 'banner'
                        ? 'opacity-100 bg-sky-950/75 backdrop-blur-[2px]'
                        : isDraggingOverSettings && activeDropZone !== 'avatar'
                        ? 'opacity-90 bg-slate-950/55'
                        : isUploadingMedia === 'banner'
                        ? 'opacity-100 bg-slate-950/70'
                        : 'opacity-0 group-hover:opacity-100 bg-black/45'
                    }`}
                  >
                    {isUploadingMedia === 'banner' ? (
                      <RefreshCw className="w-5 h-5 text-sky-300 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4 text-sky-300" />
                    )}
                    <span className="text-[11px] font-bold text-white px-2 text-center">
                      {isUploadingMedia === 'banner'
                        ? pick('Đang xử lý ảnh bìa...', 'Processing banner...', '正在处理横幅...')
                        : activeDropZone === 'banner'
                        ? pick('Thả để đổi Ảnh Bìa', 'Drop to update Banner', '松开更换横幅')
                        : pick('Ảnh Bìa (Kéo thả / Bấm)', 'Banner (Drop / Click)', '横幅（拖放 / 点击）')}
                    </span>
                  </div>
                </div>

                {/* Phần thân thẻ + FRAME ẢNH ĐẠI DIỆN */}
                <div className="px-3.5 pb-3.5 pt-10 relative bg-[#1e1f22]">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      avatarFileInputRef.current?.click();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        avatarFileInputRef.current?.click();
                      }
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsDraggingOverSettings(true);
                      setActiveDropZone('avatar');
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (activeDropZone !== 'avatar') setActiveDropZone('avatar');
                    }}
                    onDragLeave={(e) => {
                      e.stopPropagation();
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setActiveDropZone((prev) => (prev === 'avatar' ? null : prev));
                      }
                    }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsDraggingOverSettings(false);
                      setActiveDropZone(null);
                      const droppedFile = e.dataTransfer?.files?.[0];
                      if (droppedFile) {
                        await onProfileMediaFile(droppedFile, 'avatar');
                      }
                    }}
                    title={pick('Bấm hoặc kéo thả ảnh / GIF vào vòng tròn này để đổi Ảnh Đại Diện', 'Click or drop an image / GIF here to change Avatar', '点击或拖放图片 / GIF 到此圆框更换头像')}
                    className={`absolute -top-9 left-3.5 z-30 w-[72px] h-[72px] rounded-full cursor-pointer group transition-transform ${
                      activeDropZone === 'avatar' ? 'scale-110' : 'hover:scale-105'
                    }`}
                  >
                    <div
                      className={`w-full h-full rounded-full flex items-center justify-center font-bold text-white text-xl shadow-lg overflow-hidden relative transition-all ${
                        activeDropZone === 'avatar'
                          ? 'ring-4 ring-emerald-400'
                          : isDraggingOverSettings
                          ? 'ring-4 ring-dashed ring-emerald-400/80'
                          : 'ring-4 ring-[#1e1f22]'
                      }`}
                      style={{ backgroundColor: avatarColor }}
                    >
                      <span>{(editDisplayName || 'U')[0].toUpperCase()}</span>
                      {customAvatarUrl && (
                        <img
                          src={customAvatarUrl}
                          alt="Avatar"
                          className="absolute inset-0 w-full h-full object-cover z-10"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      )}

                      <div
                        className={`absolute inset-0 z-20 flex flex-col items-center justify-center rounded-full transition-opacity pointer-events-none ${
                          activeDropZone === 'avatar'
                            ? 'opacity-100 bg-emerald-950/80'
                            : isUploadingMedia === 'avatar'
                            ? 'opacity-100 bg-slate-950/75'
                            : isDraggingOverSettings
                            ? 'opacity-85 bg-slate-950/60'
                            : 'opacity-0 group-hover:opacity-100 bg-black/55'
                        }`}
                      >
                        {isUploadingMedia === 'avatar' ? (
                          <RefreshCw className="w-4 h-4 text-emerald-300 animate-spin" />
                        ) : (
                          <Camera className="w-4 h-4 text-emerald-300" />
                        )}
                        <span className="text-[8.5px] font-bold text-white leading-tight mt-0.5 px-1 text-center">
                          {activeDropZone === 'avatar'
                            ? pick('Thả Avatar', 'Drop Avatar', '松开换头像')
                            : 'Avatar'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-sm font-bold text-white truncate">{editDisplayName || displayName}</h4>
                    <UserBadgeTag badgeId={equippedBadgeId} isDev={isDev} isWebAdmin={isWebAdmin} lang={currentLang} compact />
                  </div>
                  <p className="text-[10.5px] text-slate-400 font-medium">@{displayUsername}</p>
                  <div className="my-2 h-px w-full bg-slate-800" />
                  <p className="text-[11px] text-slate-300 italic">"{customBio}"</p>
                </div>
              </div>

              <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 text-[10.5px] text-slate-400 flex items-center gap-2">
                <Upload className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>
                  {pick(
                    'Mẹo: Kéo ảnh/GIF thả trúng vòng tròn sẽ đổi Ảnh Đại Diện; thả lên nền phía trên sẽ đổi Ảnh Bìa.',
                    'Tip: Drop on the circle to change Avatar; drop on the top banner area to change Banner.',
                    '提示：拖放到圆形区域可更换头像；拖放到上方背景区域可更换横幅。'
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
