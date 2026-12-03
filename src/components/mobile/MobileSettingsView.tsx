import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth, getClientDeviceId } from '../../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag } from '../../context/LanguageContext';
import { auth } from '../../firebase/config';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Laptop,
  Smartphone,
  Monitor,
  Tablet,
  Tv,
  Volume2,
  VolumeX,
  DownloadCloud,
  LogOut,
  User,
  Check,
  Palette,
  RefreshCw,
  Shuffle,
  Mail,
  Copy,
  ShieldCheck,
  Camera,
  Trash2,
  HardDrive,
  Phone,
  Globe,
  KeyRound,
  MonitorSmartphone,
  Database,
  Scale,
  AlertCircle,
  CheckCircle2,
  Code2,
  Award,
  Trophy,
  ShieldAlert,
  Ban,
  Unlock,
  Languages,
  Bell,
  Bug,
  Clock,
  Loader2
} from 'lucide-react';
import { LoginSession } from '../types';
import { AVATAR_COLORS, getDeviceTypeInfo, generateDefaultDeviceName } from '../../utils/device';
import { playReceiveSound } from '../../utils/sound';
import { getPwaStorageEstimate, cleanAllPwaCachesAndBloat, StorageEstimateInfo } from '../../utils/pwaStorageCleaner';
import { isDevUser } from '../../utils/devModeration';
import { useLocalDevMode } from '../../utils/localDevMode';
import { DeveloperModePanel } from '../DeveloperModePanel';
import { processProfileImageFile, ProfileMediaTarget } from '../../utils/profileMedia';
import { BadgePickerModal } from '../BadgePickerModal';
import { AchievementsShowcase } from '../AchievementsShowcase';
import { UserBadgeTag, getBadgeLabel, resolveEffectiveBadge, ProfileBadgeDef, PROFILE_BADGES } from '../../utils/badges';
import { useAchievements } from '../../context/AchievementContext';
import { usePeerSafety } from '../../utils/peerSafety';
import { MessageTranslationPreview } from '../MessageTranslationPreview';
import {
  requestNotificationPermission,
  getDesktopNotificationPermission,
  isDesktopNotificationsEnabled,
  setDesktopNotificationsEnabled,
  sendDesktopMessageNotification,
  DESKTOP_NOTIFY_CHANGE_EVENT,
  DesktopNotificationPermissionState,
} from '../../utils/desktopNotification';

import { pushPageRoute } from '../../utils/urlRoute';

export interface MobileSettingsViewProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRules?: () => void;
  onOpenDevConsole?: () => void;
  onOpenDevPage?: () => void;
  onOpenAchievementsPage?: () => void;
  onOpenBugsPage?: () => void;
  basePage?: string;
  initialScreen?: string;
  initialBadgePickerOpen?: boolean;
}

type MobileSettingsScreen =
  | 'hub'
  | 'device'
  | 'profile'
  | 'language'
  | 'message_language'
  | 'security'
  | 'sessions'
  | 'achievements'
  | 'developer';

function normalizeMobileSettingsScreen(raw?: string): MobileSettingsScreen {
  if (raw === 'device' || raw === 'account') return 'device';
  if (raw === 'profile' || raw === 'appearance') return 'profile';
  if (raw === 'language') return 'language';
  if (raw === 'message_language') return 'message_language';
  if (raw === 'security' || raw === 'notifications') return 'security';
  if (raw === 'sessions') return 'sessions';
  if (raw === 'developer') return 'developer';
  return 'hub';
}

export const MobileSettingsView: React.FC<MobileSettingsViewProps> = ({
  isOpen,
  onClose,
  onOpenRules,
  onOpenDevConsole,
  onOpenDevPage,
  onOpenAchievementsPage,
  onOpenBugsPage,
  basePage = 'send',
  initialScreen,
  initialBadgePickerOpen = false,
}) => {
  const {
    currentUser,
    userProfile,
    settings,
    updateSettings,
    logout,
    changePassword,
    updateDisplayName,
    linkPhoneNumber,
    sendEmailVerificationCode,
    verifyEmailCodeAndLink,
    getLoginSessions,
    logoutSession,
    logoutAllDevices
  } = useAuth();
  const { t, currentLang, setLanguage, messageLang, hasCustomMessageLang, setMessageLang, languages } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);
  const activeMessageLangObj = useMemo(
    () => languages.find((l) => l.code === messageLang) || languages[0],
    [languages, messageLang]
  );
  const isDev = isDevUser(currentUser?.email);
  const { isWebAdmin, isVerified, unlockedBadgeIds, achievementStats, unlocked100Count, achievementLevel } = useAchievements();
  const { canAccessDevTab } = useLocalDevMode(isDev);
  const { blockedPeers, guardMode, setGuardMode, unblockPeer } = usePeerSafety();

  const [screen, setScreen] = useState<MobileSettingsScreen>(() => normalizeMobileSettingsScreen(initialScreen));

  const syncMobileSettingsRoute = (nextScreen: MobileSettingsScreen, badgeOpen = false) => {
    const base = basePage || 'send';
    const segs = nextScreen === 'hub' ? [base, 'settings'] : [base, 'settings', nextScreen];
    if (badgeOpen) segs.push('badges');
    pushPageRoute(segs);
  };

  const navigateScreen = (nextScreen: MobileSettingsScreen) => {
    setScreen(nextScreen);
    syncMobileSettingsRoute(nextScreen, false);
  };

  useEffect(() => {
    if (screen === 'developer' && !canAccessDevTab) {
      setScreen('hub');
    }
  }, [screen, canAccessDevTab]);

  // Form states
  const [deviceName, setDeviceName] = useState(settings.deviceName);
  const [autoAccept, setAutoAccept] = useState(settings.autoAccept);
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [desktopNotifPermission, setDesktopNotifPermission] = useState<DesktopNotificationPermissionState>(() =>
    getDesktopNotificationPermission()
  );
  const [desktopNotifEnabled, setDesktopNotifEnabled] = useState<boolean>(() =>
    isDesktopNotificationsEnabled()
  );

  useEffect(() => {
    const syncDesktopNotif = () => {
      setDesktopNotifPermission(getDesktopNotificationPermission());
      setDesktopNotifEnabled(isDesktopNotificationsEnabled());
    };
    window.addEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncDesktopNotif);
    window.addEventListener('focus', syncDesktopNotif);
    return () => {
      window.removeEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncDesktopNotif);
      window.removeEventListener('focus', syncDesktopNotif);
    };
  }, [isOpen]);
  const [avatarColor, setAvatarColor] = useState(settings.avatarColor);
  const [customBadgeText, setCustomBadgeText] = useState<string>(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
  const [customBio, setCustomBio] = useState<string>(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed data transfer.', '随时准备高速收发数据。'));
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | undefined>(settings.customAvatarUrl);
  const [customBannerUrl, setCustomBannerUrl] = useState<string | undefined>(settings.bannerUrl);
  const [equippedBadgeId, setEquippedBadgeId] = useState<string | null>(settings.equippedBadgeId ?? userProfile?.equippedBadgeId ?? null);
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
  const [activeDropZone, setActiveDropZone] = useState<ProfileMediaTarget | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState<ProfileMediaTarget | null>(null);

  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Account & Username
  const rawUsername =
    userProfile?.username ||
    (currentUser?.email?.includes('@cloudsend.local')
      ? currentUser.email.split('@')[0]
      : currentUser?.displayName || '');
  const [editDisplayName, setEditDisplayName] = useState(userProfile?.displayName || currentUser?.displayName || '');

  // Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Email OTP Linking
  const isSocialOnlyAccount = Boolean(
    !userProfile?.username &&
      auth.currentUser?.providerData?.some(
        (p: any) => p.providerId === 'google.com' || p.providerId === 'facebook.com' || p.providerId === 'github.com'
      )
  );
  const isLinkedEmail = Boolean(
    currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_')
  );
  const isEmailFullyVerified = Boolean(userProfile?.isEmailVerified || (isLinkedEmail && userProfile?.linkedEmail));
  const [linkEmailInput, setLinkEmailInput] = useState(
    isLinkedEmail ? currentUser?.email || userProfile?.linkedEmail || '' : ''
  );
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpExpiresTimestamp, setOtpExpiresTimestamp] = useState<number | null>(null);
  const [otpTimeLeftSeconds, setOtpTimeLeftSeconds] = useState<number>(0);
  const [isOtpExpired, setIsOtpExpired] = useState(false);
  const [otpServerNote, setOtpServerNote] = useState<string | null>(null);
  const [otpBackupCode, setOtpBackupCode] = useState<string | null>(null);
  const [isEditingLinkedEmail, setIsEditingLinkedEmail] = useState(false);
  const [linkEmailSuccess, setLinkEmailSuccess] = useState<string | null>(null);
  const [linkEmailError, setLinkEmailError] = useState<string | null>(null);

  // Phone Linking
  const currentLinkedPhone =
    userProfile?.phone || userProfile?.linkedPhone || userProfile?.phoneNumber || currentUser?.phone || '';
  const [phoneInput, setPhoneInput] = useState(currentLinkedPhone);
  const [isLinkingPhone, setIsLinkingPhone] = useState(false);
  const [phoneLinkSuccess, setPhoneLinkSuccess] = useState<string | null>(null);
  const [phoneLinkError, setPhoneLinkError] = useState<string | null>(null);

  // Storage
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [isCleaningStorage, setIsCleaningStorage] = useState(false);

  // Sessions
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [showLogoutAllConfirm, setShowLogoutAllConfirm] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Pairing Code
  const [copiedPairingCode, setCopiedPairingCode] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>(() =>
    typeof window !== 'undefined' ? getClientDeviceId() : ''
  );

  const pairingCode = useMemo(() => {
    if (!currentDeviceId) return '------';
    return currentDeviceId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  }, [currentDeviceId]);

  const showQuickToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 2400);
  };

  useEffect(() => {
    if (isOpen) {
      setScreen(normalizeMobileSettingsScreen(initialScreen));
      setIsBadgeModalOpen(Boolean(initialBadgePickerOpen));
      setDeviceName(settings.deviceName);
      setAvatarColor(settings.avatarColor);
      setAutoAccept(settings.autoAccept);
      setSoundEnabled(settings.soundEnabled);
      setCustomBadgeText(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
      setCustomBio(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed data transfer.', '随时准备高速收发数据。'));
      setCustomAvatarUrl(settings.customAvatarUrl);
      setCustomBannerUrl(settings.bannerUrl);
      setEquippedBadgeId(settings.equippedBadgeId ?? userProfile?.equippedBadgeId ?? null);
      setEditDisplayName(userProfile?.displayName || currentUser?.displayName || '');
      setLinkEmailInput(isLinkedEmail ? currentUser?.email || userProfile?.linkedEmail || '' : '');
      setPhoneInput(currentLinkedPhone);
      setLinkEmailError(null);
      setLinkEmailSuccess(null);
      setOtpServerNote(null);
      setOtpBackupCode(null);
      setIsOtpSent(false);
      setOtpCodeInput('');
      setOtpExpiresTimestamp(null);
      setIsOtpExpired(false);
      setIsEditingLinkedEmail(false);
      setPhoneLinkError(null);
      setPhoneLinkSuccess(null);
      setPasswordError(null);
      setPasswordSuccess(null);
      setShowLogoutAllConfirm(false);
      getPwaStorageEstimate().then(setStorageInfo).catch(() => {});
    }
  }, [isOpen, settings, currentUser, userProfile, isLinkedEmail, currentLinkedPhone]);

  const fetchSessions = async () => {
    setIsLoadingSessions(true);
    try {
      const list = await getLoginSessions();
      setSessions(list);
    } catch {
      // ignore
    } finally {
      setIsLoadingSessions(false);
    }
  };

  useEffect(() => {
    if (isOpen && screen === 'sessions') {
      fetchSessions();
    }
  }, [isOpen, screen]);

  useEffect(() => {
    if (!isOtpSent || !otpExpiresTimestamp) return;
    const updateTimer = () => {
      const diffMs = otpExpiresTimestamp - Date.now();
      const secondsLeft = Math.max(0, Math.floor(diffMs / 1000));
      setOtpTimeLeftSeconds(secondsLeft);
      if (secondsLeft <= 0) {
        setIsOtpExpired(true);
      }
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [isOtpSent, otpExpiresTimestamp]);

  const formatOtpCountdown = (totalSec: number) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleProfileMediaFile = async (file: File, target: ProfileMediaTarget) => {
    setIsUploadingMedia(target);
    try {
      const result = await processProfileImageFile(file, target);
      if (!result) return;
      if (target === 'avatar') {
        setCustomAvatarUrl(result);
        await updateSettings({ customAvatarUrl: result });
      } else {
        setCustomBannerUrl(result);
        await updateSettings({ bannerUrl: result });
      }
      showQuickToast(t('settings.save_success_toast'));
    } catch (err: any) {
      showQuickToast(
        err?.message ||
          pick('Không thể xử lý tệp ảnh.', 'Could not process image.', '无法处理图片。')
      );
    } finally {
      setIsUploadingMedia(null);
    }
  };

  const handleAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleProfileMediaFile(file, 'avatar');
  };

  const handleBannerFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleProfileMediaFile(file, 'banner');
  };

  const handleToggleAutoAccept = async () => {
    const next = !autoAccept;
    setAutoAccept(next);
    await updateSettings({ autoAccept: next });
    showQuickToast(t('settings.save_success_toast'));
  };

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    await updateSettings({ soundEnabled: next });
    if (next) playReceiveSound();
    showQuickToast(t('settings.save_success_toast'));
  };

  const handleSaveChanges = async () => {
    setIsSaving(true);
    const nextDeviceName = (deviceName || settings.deviceName).trim();
    const nextDisplayName = (editDisplayName || userProfile?.displayName || currentUser?.displayName || nextDeviceName).trim();
    const currentCanonicalName = (userProfile?.displayName || currentUser?.displayName || '').trim();
    await updateSettings({
      deviceName: nextDeviceName,
      avatarColor,
      autoAccept,
      soundEnabled,
      customBadgeText: customBadgeText.trim(),
      customBio: customBio.trim(),
      customAvatarUrl,
      bannerUrl: customBannerUrl,
      equippedBadgeId: equippedBadgeId || null,
    });
    if (nextDisplayName && nextDisplayName !== currentCanonicalName) {
      try {
        await updateDisplayName(nextDisplayName);
      } catch {}
    }
    setIsSaving(false);
    showQuickToast(t('settings.save_success_toast'));
  };

  const handleCleanStorage = async () => {
    setIsCleaningStorage(true);
    try {
      const { freedMb } = await cleanAllPwaCachesAndBloat();
      const updated = await getPwaStorageEstimate();
      setStorageInfo(updated);
      showQuickToast(
        pick(
          'Đã dọn {amount}',
          'Freed {amount}',
          '已清理 {amount}'
        ).replace('{amount}', freedMb > 0 ? `${freedMb} MB` : pick('bộ nhớ đệm', 'cache', '缓存'))
      );
    } catch {
      // ignore
    } finally {
      setIsCleaningStorage(false);
    }
  };

  const handleCopyPairingCode = () => {
    if (!pairingCode) return;
    navigator.clipboard.writeText(pairingCode);
    setCopiedPairingCode(true);
    setTimeout(() => setCopiedPairingCode(false), 1800);
  };

  const handleRegeneratePairingCode = () => {
    const newId = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
    localStorage.setItem('cloudsend_client_device_id', newId);
    setCurrentDeviceId(newId);
    showQuickToast(pick('Đã tạo mã ghép mới', 'Generated new pairing PIN', '已生成新配对码'));
  };

  const handleCopyUsername = () => {
    if (!rawUsername) return;
    navigator.clipboard.writeText(rawUsername);
    setCopiedUsername(true);
    setTimeout(() => setCopiedUsername(false), 1800);
  };

  const handleLinkPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneLinkError(null);
    setPhoneLinkSuccess(null);
    setIsLinkingPhone(true);
    try {
      const saved = await linkPhoneNumber(phoneInput);
      setPhoneInput(saved);
      setPhoneLinkSuccess(pick('Đã liên kết {val}!', 'Linked {val}!', '已绑定 {val}！').replace('{val}', saved));
    } catch (err: any) {
      setPhoneLinkError(err?.message || pick('Không thể liên kết SĐT.', 'Unable to link phone.', '无法绑定手机号。'));
    } finally {
      setIsLinkingPhone(false);
    }
  };

  const handleSendEmailOtp = async () => {
    setLinkEmailError(null);
    setLinkEmailSuccess(null);
    setIsSendingOtp(true);
    try {
      const res = await sendEmailVerificationCode(linkEmailInput);
      setIsOtpSent(true);
      setOtpCodeInput('');
      setOtpExpiresTimestamp(res.expiresTimestamp);
      setOtpTimeLeftSeconds(Math.max(0, Math.floor((res.expiresTimestamp - Date.now()) / 1000)));
      setIsOtpExpired(false);
      if (res.isRealSmtp) {
        setOtpServerNote(null);
        setOtpBackupCode(null);
      } else {
        setOtpServerNote(
          res.serverMessage ||
            pick(
              'Hệ thống đã tạo mã OTP 6 chữ số (hiệu lực 15 phút).',
              'Generated a 6-digit OTP code (valid for 15 minutes).',
              '已生成 6 位 OTP 验证码（15 分钟内有效）。'
            )
        );
        setOtpBackupCode(res.code);
      }
    } catch (err: any) {
      setLinkEmailError(err?.message || pick('Không thể gửi mã OTP.', 'Could not send OTP code.', '无法发送 OTP 验证码。'));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkEmailError(null);
    setLinkEmailSuccess(null);
    setIsVerifyingOtp(true);
    try {
      await verifyEmailCodeAndLink(linkEmailInput, otpCodeInput);
      setIsOtpSent(false);
      setOtpCodeInput('');
      setOtpExpiresTimestamp(null);
      setIsOtpExpired(false);
      setOtpServerNote(null);
      setOtpBackupCode(null);
      setIsEditingLinkedEmail(false);
      setLinkEmailSuccess(
        pick('Xác thực OTP và liên kết {val} thành công!', 'Verified OTP and linked {val}!', 'OTP 验证并绑定 {val} 成功！').replace(
          '{val}',
          linkEmailInput.trim().toLowerCase()
        )
      );
    } catch (err: any) {
      if (err?.code === 'OTP_EXPIRED') {
        setIsOtpExpired(true);
      }
      setLinkEmailError(err?.message || pick('Mã xác thực OTP không hợp lệ.', 'Invalid OTP verification code.', 'OTP 验证码无效。'));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleCancelEmailOtp = () => {
    setIsOtpSent(false);
    setOtpCodeInput('');
    setOtpExpiresTimestamp(null);
    setIsOtpExpired(false);
    setOtpServerNote(null);
    setOtpBackupCode(null);
    setLinkEmailError(null);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (!currentPassword) {
      setPasswordError(pick('Vui lòng nhập mật khẩu cũ.', 'Enter current password.', '请输入当前密码。'));
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError(pick('Mật khẩu mới tối thiểu 6 ký tự.', 'New password min 6 chars.', '新密码至少 6 个字符。'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(pick('Mật khẩu xác nhận không khớp.', 'Passwords do not match.', '两次密码不一致。'));
      return;
    }
    setIsUpdatingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(pick('Đổi mật khẩu thành công!', 'Password updated!', '密码修改成功！'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      setPasswordError(err?.message || pick('Không thể đổi mật khẩu.', 'Could not update password.', '无法修改密码。'));
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDirectLogout = async () => {
    setIsLoggingOut(true);
    onClose();
    await logout();
  };

  const handleLogoutAllConfirm = async () => {
    setIsLoggingOutAll(true);
    try {
      await logoutAllDevices();
      onClose();
    } finally {
      setIsLoggingOutAll(false);
    }
  };

  if (!isOpen) return null;

  const deviceInfo = getDeviceTypeInfo(settings.deviceType, currentLang);
  const displayName = editDisplayName || userProfile?.displayName || currentUser?.displayName || settings.deviceName || 'ClSend';
  const displayUsername = rawUsername || 'user';
  const displayAvatar =
    customAvatarUrl ||
    currentUser?.photoURL ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`;
  const activeLanguageObj = languages.find((l) => l.code === currentLang) || languages[0];

  const renderDeviceIcon = (type: string, sizeClass = 'w-5 h-5') => {
    switch (type) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-sky-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-amber-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  const formatSessionTime = (isoString?: string) => {
    if (!isoString) return pick('Vừa xong', 'Just now', '刚刚');
    try {
      return new Date(isoString).toLocaleString(getLocaleTag(currentLang), {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const screenTitles: Record<MobileSettingsScreen, string> = {
    hub: t('nav.mobile_settings', 'Cài đặt'),
    device: t('settings.tab_device', 'Thiết Bị & Mạng'),
    profile: t('settings.tab_design', 'Hồ Sơ & Giao Diện'),
    language: t('settings.language', 'Ngôn ngữ giao diện'),
    message_language: pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言'),
    security: t('settings.tab_account', 'Tài Khoản & Bảo Mật'),
    sessions: t('settings.sessions_title', 'Thiết bị đang đăng nhập').replace(/^\d+\.\s*/, ''),
    achievements: pick('Thành tựu', 'Achievements', '成就'),
    developer: pick('Chế độ Nhà phát triển', 'Developer Mode', '开发者模式')
  };

  return (
    <div
      id="mobile-settings-frame"
      className="fixed inset-0 z-50 bg-[#0b0f19] text-slate-100 flex flex-col w-full h-[100dvh] overflow-hidden animate-in fade-in duration-150"
    >
      {/* Mobile Top App Bar (~54px compact sticky header) */}
      <header className="shrink-0 h-[54px] px-2 bg-[#0b0f19]/95 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between safe-top safe-left safe-right">
        <button
          type="button"
          onClick={() => {
            if (screen === 'hub') {
              onClose();
            } else {
              navigateScreen('hub');
            }
          }}
          className="min-w-[44px] min-h-[44px] px-2 flex items-center justify-start gap-1 text-slate-300 hover:text-white active:scale-95 transition-transform cursor-pointer"
          aria-label={screen === 'hub' ? t('settings.close_btn', 'Đóng') : 'Back'}
        >
          {screen === 'hub' ? (
            <X className="w-5 h-5" />
          ) : (
            <>
              <ChevronLeft className="w-5 h-5 text-emerald-400" />
              <span className="text-xs font-semibold text-emerald-400">
                {pick('Cài đặt', 'Settings', '设置')}
              </span>
            </>
          )}
        </button>

        <h1 className="text-sm font-bold text-white truncate px-2 text-center">
          {screenTitles[screen]}
        </h1>

        {screen === 'device' || screen === 'profile' ? (
          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={isSaving}
            className="min-w-[44px] min-h-[44px] px-3 flex items-center justify-end text-xs font-bold text-emerald-400 active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : pick('Lưu', 'Save', '保存')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] px-2 flex items-center justify-end text-slate-400 hover:text-white active:scale-95 transition-transform cursor-pointer"
            aria-label={t('settings.close_btn', 'Đóng')}
          >
            {screen !== 'hub' ? <X className="w-5 h-5" /> : <span className="w-5" />}
          </button>
        )}
      </header>

      {/* Floating Feedback Toast */}
      {savedToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-emerald-500 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {screen === 'achievements' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden max-w-lg mx-auto w-full">
          <AchievementsShowcase compact />
        </div>
      ) : (
      /* Scrollable Viewport Content */
      <div
        className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 space-y-5"
        style={{ paddingBottom: 'max(28px, calc(env(safe-area-inset-bottom, 0px) + 24px))' }}
      >
        <div className="max-w-lg mx-auto w-full space-y-5">
          {/* ======================= HUB SCREEN ======================= */}
          {screen === 'hub' && (
            <>
              {/* Profile Summary Card */}
              <button
                type="button"
                onClick={() => navigateScreen('profile')}
                className="w-full text-left rounded-3xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-lg active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div
                  className="h-14 w-full relative overflow-hidden opacity-90"
                  style={{
                    background: 'linear-gradient(120deg, rgba(16,185,129,0.42), rgba(14,165,233,0.32))'
                  }}
                >
                  {customBannerUrl && (
                    <img
                      src={customBannerUrl}
                      alt={displayName}
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  )}
                </div>
                <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-3 relative">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={displayAvatar}
                      alt={displayName}
                      className="w-14 h-14 -mt-7 rounded-full object-cover ring-4 ring-[#131926] bg-slate-800 shadow-md shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-base font-bold text-white truncate">{displayName}</div>
                      <div className="text-xs text-slate-400 truncate font-mono mt-0.5">
                        @{displayUsername} · {customBadgeText || 'ClSend'}
                      </div>
                    </div>
                  </div>
                  <div className="min-w-[44px] min-h-[44px] flex items-center justify-end text-slate-400 shrink-0">
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </div>
              </button>

              {/* 2-Column Mobile Stat & Utility Tiles */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-2">
                  <div className="text-[11px] font-medium text-slate-400">
                    {pick('Mã Ghép PIN', 'Pairing PIN', '配对码')}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base font-mono font-black text-emerald-400 tracking-wider">
                      #{pairingCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPairingCode}
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-xl flex items-center justify-center text-emerald-400 hover:bg-emerald-500/10 active:scale-95 transition-transform cursor-pointer"
                      aria-label={t('settings.copy', 'Sao chép')}
                    >
                      {copiedPairingCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-2">
                  <div className="text-[11px] font-medium text-slate-400">
                    {pick('Bộ nhớ đệm', 'Cache Usage', '缓存占用')}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base font-bold text-white tabular-nums">
                      {storageInfo ? `${storageInfo.usageMb} MB` : '—'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCleanStorage}
                      disabled={isCleaningStorage}
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-2 px-2.5 rounded-xl flex items-center justify-center text-xs font-bold text-teal-400 hover:bg-teal-500/10 active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
                    >
                      {isCleaningStorage ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 1: Device & Transfer Controls */}
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('settings.tab_device', 'Thiết Bị & Mạng')}
                </div>
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => navigateScreen('device')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        {renderDeviceIcon(settings.deviceType, 'w-4 h-4')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{deviceName || displayName}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {deviceInfo.label} · #{pairingCode}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  {/* Native iOS-style Switch: Auto-Accept */}
                  <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                        <DownloadCloud className="w-4 h-4 text-sky-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {t('settings.quick_save', 'Tự động nhận tệp')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {t('settings.auto_accept_desc', 'Lưu trực tiếp tệp gửi tới mà không cần bấm')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoAccept}
                      onClick={handleToggleAutoAccept}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                          autoAccept ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            autoAccept ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Native iOS-style Switch: Notification Sound */}
                  <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        {soundEnabled ? (
                          <Volume2 className="w-4 h-4 text-amber-400" />
                        ) : (
                          <VolumeX className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {t('settings.sound_notif', 'Âm thanh thông báo')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {t('settings.sound_notif_desc', 'Chuông nhẹ khi gửi/nhận tệp & tin nhắn')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => playReceiveSound()}
                      className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white active:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      {t('settings.test_sound', 'Thử')}
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={soundEnabled}
                      onClick={handleToggleSound}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                          soundEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            soundEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 2: Personalization & Language */}
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('settings.tab_design', 'Hồ Sơ & Giao Diện')}
                </div>
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => navigateScreen('profile')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-purple-500/15 border border-purple-500/25 flex items-center justify-center shrink-0">
                        <Palette className="w-4 h-4 text-purple-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Avatar, Ảnh bìa & Thẻ cá nhân', 'Avatar, Banner & Profile Card', '头像、横幅与个人名片')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">{customBio}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsBadgeModalOpen(true);
                      syncMobileSettingsRoute(screen, true);
                    }}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        <Award className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white flex items-center gap-2 flex-wrap">
                          <span>{pick('Huy hiệu', 'Badges', '徽章')}</span>
                          <span className="text-[11px] font-mono text-amber-300 tabular-nums">
                            ({unlockedBadgeIds.length}/{PROFILE_BADGES.length})
                          </span>
                          {resolveEffectiveBadge({ equippedBadgeId, isDev, isWebAdmin }) && (
                            <UserBadgeTag badgeId={equippedBadgeId} isDev={isDev} isWebAdmin={isWebAdmin} lang={currentLang} compact />
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick(
                            'Hoàn thành nhiệm vụ để mở khóa & trang bị cạnh tên',
                            'Complete missions to unlock & equip beside your name',
                            '完成任务解锁徽章并装备展示'
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateScreen('language')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-teal-500/15 border border-teal-500/25 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4 text-teal-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{t('settings.language', 'Ngôn ngữ giao diện')}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {activeLanguageObj.flag} {activeLanguageObj.name}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateScreen('message_language')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                        <Languages className="w-4 h-4 text-sky-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {activeMessageLangObj.flag} {activeMessageLangObj.name}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Group 3: Account Security & Sessions */}
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('settings.tab_account', 'Tài Khoản & Bảo Mật')}
                </div>
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                  {/* Native iOS-style Switch: Shield Verified Only */}
                  <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                        guardMode === 'verified_only'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}>
                        {guardMode === 'verified_only' ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <ShieldAlert className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Khiên: Chỉ nick xác minh', 'Shield: Verified only', '防护：仅已验证')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Chặn tệp gửi từ tài khoản Khách ẩn danh', 'Block files from Guest accounts', '拦截匿名访客发送的文件')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={guardMode === 'verified_only'}
                      onClick={() => {
                        const next = guardMode === 'verified_only' ? 'standard' : 'verified_only';
                        setGuardMode(next);
                        showQuickToast(
                          next === 'verified_only'
                            ? pick('Đã bật Khiên: Chỉ nick xác minh', 'Verified-only shield enabled', '已开启仅接收已验证模式')
                            : pick('Đã chuyển về Khiên: Tiêu chuẩn', 'Standard shield enabled', '已切换为标准防护')
                        );
                      }}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                          guardMode === 'verified_only' ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            guardMode === 'verified_only' ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigateScreen('security')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Liên kết SĐT, Email & Mật khẩu', 'Phone, Email & Password', '绑定手机、邮箱与密码')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {[
                            currentLinkedPhone || pick('Chưa có SĐT', 'No phone', '未绑定手机'),
                            isLinkedEmail ? currentUser?.email : pick('Chưa có Email', 'No email', '未绑定邮箱')
                          ].join(' · ')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateScreen('sessions')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        <MonitorSmartphone className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Thiết bị đang đăng nhập', 'Active Sessions', '已登录设备')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {t('settings.sessions_desc', 'Theo dõi thiết bị và đăng xuất từ xa')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    id="mobile-settings-achievements-btn"
                    type="button"
                    onClick={() => {
                      if (onOpenAchievementsPage) {
                        onClose();
                        onOpenAchievementsPage();
                      } else {
                        navigateScreen('achievements');
                      }
                    }}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        <Trophy className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white flex items-center gap-2">
                          <span>{pick('Thành tựu', 'Achievements', '成就')}</span>
                          <span className="text-xs font-mono text-amber-300 tabular-nums">
                            Lv.{achievementLevel.level} · {unlocked100Count}/100
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick(
                            '100 cột mốc sử dụng, bảo mật & đóng góp trên ClSend',
                            '100 transfer, security & community milestones',
                            '100 项传输、安全与社区里程碑'
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Group 4: Bug Tracker, Community Rules & DEV Tools */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {onOpenBugsPage && (
                  <button
                    id="mobile-settings-bugs-btn"
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBugsPage();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        <Bug className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Báo lỗi & Phản hồi DEV', 'Bug Tracker & DEV Feedback', '缺陷反馈与开发者回应')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Theo dõi tiến độ sửa lỗi và gửi báo cáo mới', 'Track bug fixes and submit reports', '追踪修复进度并提交反馈')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                )}

                {onOpenRules && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRules();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center shrink-0">
                        <Scale className="w-4 h-4 text-slate-300" />
                      </div>
                      <div className="text-sm font-semibold text-white">
                        {t('settings.view_rules', 'Nội Quy & Điều Khoản')}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                )}

                {isDev && (onOpenDevPage || onOpenDevConsole) && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onOpenDevPage) onOpenDevPage();
                      else if (onOpenDevConsole) onOpenDevConsole();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <Database className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-amber-300">
                          {t('settings.open_datastore', 'DEV DataStore')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Quản trị dữ liệu & kiểm duyệt', 'Admin & moderation tools', '数据与审核管理')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                  </button>
                )}

                {canAccessDevTab && (
                  <button
                    id="mobile-settings-dev-mode-btn"
                    type="button"
                    onClick={() => setScreen('developer')}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <Code2 className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
                          <span>{pick('Chế độ Nhà phát triển', 'Developer Mode', '开发者模式')}</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                            {isDev ? 'DEV' : 'LOCAL'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Debug Log, hiệu năng & cài đặt máy cục bộ', 'Debug Log, performance & local device tweaks', '调试日志、性能与本地设备设置')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                )}
              </div>

              {/* Logout CTA */}
              <button
                type="button"
                onClick={handleDirectLogout}
                disabled={isLoggingOut}
                className="w-full h-12 rounded-2xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/35 text-rose-300 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('settings.logout_this_btn', 'Đăng xuất tài khoản')}</span>
              </button>
            </>
          )}

          {/* ======================= DEVICE SUB-PAGE ======================= */}
          {screen === 'device' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {t('settings.device_name_label', 'Tên thiết bị hiển thị')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextName = generateDefaultDeviceName(settings.deviceType);
                      setDeviceName(nextName);
                      setEditDisplayName(nextName);
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 text-emerald-400 text-xs font-semibold flex items-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{t('settings.random_name', 'Ngẫu nhiên')}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => {
                    setDeviceName(e.target.value);
                    setEditDisplayName(e.target.value);
                  }}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 outline-none"
                />
              </div>

              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                    {renderDeviceIcon(settings.deviceType, 'w-5 h-5')}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">{deviceInfo.label}</div>
                    <div className="text-xs text-slate-400">{deviceInfo.description}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">{t('settings.pairing_code_label', 'Mã Ghép Nối PIN')}</div>
                    <div className="text-lg font-mono font-black text-emerald-400 tracking-widest mt-0.5">
                      #{pairingCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRegeneratePairingCode}
                      className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold flex items-center justify-center active:scale-95 cursor-pointer"
                      title={t('settings.refresh_pairing_code', 'Đổi mã mới')}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPairingCode}
                      className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      {copiedPairingCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedPairingCode ? t('settings.copied', 'Đã chép') : t('settings.copy', 'Chép')}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    {pick('Bộ nhớ đệm PWA', 'PWA Cache Storage', 'PWA 缓存')}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {storageInfo ? `${storageInfo.usageMb} MB` : '—'} ·{' '}
                    {pick('Dọn dẹp tệp đệm tạm', 'Clean cached blobs', '清理临时缓存')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCleanStorage}
                  disabled={isCleaningStorage}
                  className="min-h-[44px] px-4 rounded-xl bg-teal-600/25 border border-teal-500/35 text-teal-300 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{pick('Dọn dẹp', 'Clean', '清理')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={isSaving}
                className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 stroke-[3]" />}
                <span>{t('settings.save_changes_btn', 'Lưu thay đổi')}</span>
              </button>
            </div>
          )}

          {/* ======================= PROFILE SUB-PAGE ======================= */}
          {screen === 'profile' && (
            <div className="space-y-4">
              {/* Live Profile Card Preview with independent Avatar & Banner dropzones */}
              <div className="w-full bg-[#1e1f22] text-slate-100 rounded-3xl shadow-xl border border-slate-800 overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => bannerFileInputRef.current?.click()}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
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
                    setActiveDropZone(null);
                    const f = e.dataTransfer?.files?.[0];
                    if (f) await handleProfileMediaFile(f, 'banner');
                  }}
                  className={`h-26 w-full relative overflow-hidden cursor-pointer z-10 ${
                    activeDropZone === 'banner' ? 'ring-2 ring-inset ring-sky-400' : ''
                  }`}
                  style={{
                    background: 'linear-gradient(to right, #059669, #0d9488)'
                  }}
                >
                  {customBannerUrl && (
                    <img
                      src={customBannerUrl}
                      alt={displayName}
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  )}
                  {(activeDropZone === 'banner' || isUploadingMedia === 'banner') && (
                    <div className="absolute inset-0 z-10 bg-sky-950/75 flex items-center justify-center text-xs font-bold text-white pointer-events-none">
                      {isUploadingMedia === 'banner'
                        ? pick('Đang tải ảnh bìa...', 'Uploading banner...', '上传横幅中...')
                        : pick('Thả để đổi Ảnh Bìa', 'Drop for Banner', '松开更换横幅')}
                    </div>
                  )}
                </div>
                <div className="px-4 pb-4 pt-9 relative">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      avatarFileInputRef.current?.click();
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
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
                      setActiveDropZone(null);
                      const f = e.dataTransfer?.files?.[0];
                      if (f) await handleProfileMediaFile(f, 'avatar');
                    }}
                    className={`absolute -top-8 left-4 z-30 w-16 h-16 rounded-full cursor-pointer overflow-hidden transition-all ${
                      activeDropZone === 'avatar' ? 'ring-4 ring-emerald-400 scale-110' : 'ring-4 ring-[#1e1f22]'
                    }`}
                  >
                    <div
                      className="w-full h-full rounded-full flex items-center justify-center font-bold text-white text-xl shadow-lg"
                      style={{ backgroundColor: avatarColor }}
                    >
                      {(editDisplayName || 'U')[0].toUpperCase()}
                    </div>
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
                    {(activeDropZone === 'avatar' || isUploadingMedia === 'avatar') && (
                      <div className="absolute inset-0 z-20 bg-emerald-950/80 flex items-center justify-center text-[9px] font-bold text-white text-center px-1 pointer-events-none">
                        {isUploadingMedia === 'avatar' ? '...' : 'Avatar'}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <h4 className="text-base font-bold text-white truncate">{editDisplayName || displayName}</h4>
                      <UserBadgeTag badgeId={equippedBadgeId} isDev={isDev} isWebAdmin={isWebAdmin} lang={currentLang} compact />
                    </div>
                    <span className="text-xs text-amber-300 font-semibold truncate max-w-[140px]">
                      {customBadgeText || 'ClSend'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono">@{displayUsername}</p>
                  <div className="my-2.5 h-px w-full bg-slate-800" />
                  <p className="text-xs text-slate-300 italic">{customBio}</p>
                </div>
              </div>

              {/* Avatar & Banner Upload Buttons */}
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="file"
                  ref={avatarFileInputRef}
                  onChange={handleAvatarFileUpload}
                  accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  disabled={isUploadingMedia === 'avatar'}
                  className="min-h-[48px] px-3 rounded-2xl bg-slate-900 border border-slate-800 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isUploadingMedia === 'avatar' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  <span>{t('settings.upload_photo', 'Đổi Avatar')}</span>
                </button>

                <input
                  type="file"
                  ref={bannerFileInputRef}
                  onChange={handleBannerFileUpload}
                  accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => bannerFileInputRef.current?.click()}
                  disabled={isUploadingMedia === 'banner'}
                  className="min-h-[48px] px-3 rounded-2xl bg-slate-900 border border-slate-800 text-sky-300 text-xs font-bold flex items-center justify-center gap-2 active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isUploadingMedia === 'banner' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  <span>{t('settings.change_banner', 'Đổi ảnh bìa')}</span>
                </button>
              </div>

              {(customAvatarUrl || customBannerUrl) && (
                <div className="flex items-center gap-2">
                  {customAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAvatarUrl(undefined);
                        updateSettings({ customAvatarUrl: undefined });
                      }}
                      className="flex-1 min-h-[44px] rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      {t('settings.delete_photo', 'Xóa Avatar')}
                    </button>
                  )}
                  {customBannerUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBannerUrl(undefined);
                        updateSettings({ bannerUrl: undefined });
                      }}
                      className="flex-1 min-h-[44px] rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      {t('settings.delete_banner', 'Xóa ảnh bìa')}
                    </button>
                  )}
                </div>
              )}

              {/* Avatar Color Swatches */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-2.5">
                <div className="text-xs font-bold text-slate-300">{t('settings.default_color', 'Màu mặc định')}</div>
                <div className="flex items-center gap-3 flex-wrap">
                  {AVATAR_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setAvatarColor(col)}
                      className={`w-10 h-10 rounded-full transition-transform cursor-pointer ${
                        avatarColor === col ? 'ring-2 ring-white scale-110' : 'opacity-75'
                      }`}
                      style={{ backgroundColor: col }}
                      aria-label={col}
                    />
                  ))}
                </div>
              </div>

              {/* Editable Profile Fields */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1.5">
                    {pick('Tên hiển thị', 'Display Name', '显示名称')}
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={editDisplayName}
                    onChange={(e) => {
                      setEditDisplayName(e.target.value);
                      setDeviceName(e.target.value);
                    }}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label className="text-xs font-bold text-slate-400">
                      {pick(
                        `Huy hiệu (${unlockedBadgeIds.length}/${PROFILE_BADGES.length})`,
                        `Badges (${unlockedBadgeIds.length}/${PROFILE_BADGES.length})`,
                        `徽章 (${unlockedBadgeIds.length}/${PROFILE_BADGES.length})`
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsBadgeModalOpen(true)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500/15 active:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Award className="w-4 h-4 text-amber-400" />
                      <span>{pick('Huy hiệu', 'Badges', '徽章')}</span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] text-slate-400">{pick('Đang trang bị:', 'Equipped:', '当前装备：')}</span>
                    {resolveEffectiveBadge({ equippedBadgeId, isDev, isWebAdmin }) ? (
                      <UserBadgeTag badgeId={equippedBadgeId} isDev={isDev} isWebAdmin={isWebAdmin} lang={currentLang} compact />
                    ) : (
                      <span className="text-[11px] text-slate-500 italic">
                        {pick('Chưa chọn huy hiệu', 'None selected', '暂未选择')}
                      </span>
                    )}
                  </div>
                  <label className="block text-xs font-bold text-slate-400 mb-1.5">
                    {pick('Danh hiệu phụ trên ảnh bìa', 'Banner Tagline', '横幅标签文本')}
                  </label>
                  <input
                    type="text"
                    value={customBadgeText}
                    onChange={(e) => setCustomBadgeText(e.target.value)}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1.5">
                    {t('settings.bio_label', 'Tiểu sử / Lời chào')}
                  </label>
                  <textarea
                    rows={3}
                    value={customBio}
                    onChange={(e) => setCustomBio(e.target.value)}
                    className="w-full p-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white resize-none outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={isSaving}
                className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 stroke-[3]" />}
                <span>{t('settings.save_changes_btn', 'Lưu thay đổi')}</span>
              </button>
            </div>
          )}

          {/* ======================= LANGUAGE SUB-PAGE ======================= */}
          {screen === 'language' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => navigateScreen('message_language')}
                className="w-full rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                    <Languages className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">
                      {pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言')}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {activeMessageLangObj.flag} {activeMessageLangObj.name} · {pick('Xem trước & tùy chỉnh', 'Preview & customize', '预览与自定义')}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>

              <div translate="no" className="notranslate rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {languages.map((lang) => {
                  const isSelected = currentLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code);
                        showQuickToast(`${lang.flag} ${lang.name}`);
                      }}
                      className={`w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-emerald-500/15' : 'active:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <div className={`text-sm font-bold truncate ${isSelected ? 'text-emerald-300' : 'text-white'}`}>
                            {lang.name}
                          </div>
                          <div className="text-xs text-slate-400 truncate">{lang.label}</div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-5 h-5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ======================= MESSAGE LANGUAGE SUB-PAGE ======================= */}
          {screen === 'message_language' && (
            <div className="space-y-4">
              <MessageTranslationPreview targetLang={messageLang} uiLang={currentLang} compact />

              <button
                type="button"
                onClick={() => {
                  setMessageLang(null);
                  showQuickToast(pick('Đã đồng bộ theo ngôn ngữ giao diện', 'Synced with UI language', '已跟随界面语言'));
                }}
                className={`w-full min-h-[48px] px-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  !hasCustomMessageLang
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900/90 border-slate-800 text-slate-200 active:bg-slate-800/70'
                }`}
              >
                <span>{pick('Theo ngôn ngữ giao diện', 'Match UI language', '跟随界面语言')}</span>
                {!hasCustomMessageLang && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
              </button>

              <div translate="no" className="notranslate rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {languages.map((lang) => {
                  const isSelected = messageLang === lang.code;
                  return (
                    <button
                      key={`mob_msg_lang_${lang.code}`}
                      type="button"
                      onClick={() => {
                        setMessageLang(lang.code);
                        showQuickToast(`${lang.flag} ${lang.name}`);
                      }}
                      className={`w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-sky-500/15' : 'active:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <div className={`text-sm font-bold truncate ${isSelected ? 'text-sky-300' : 'text-white'}`}>
                            {lang.name}
                          </div>
                          <div className="text-xs text-slate-400 truncate">{lang.label}</div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-5 h-5 text-sky-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ======================= SECURITY SUB-PAGE ======================= */}
          {screen === 'security' && (
            <div className="space-y-4">
              {/* Screen Corner / OS Notifications */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                      <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{pick('Thông báo góc màn hình', 'Corner Notifications', '桌面弹窗通知')}</span>
                      {desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                          {desktopNotifEnabled ? pick('Đã bật', 'On', '已开启') : pick('Đang tắt', 'Paused', '已暂停')}
                        </span>
                      ) : desktopNotifPermission === 'denied' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                          {pick('Đang bị chặn', 'Blocked', '已拦截')}
                        </span>
                      ) : desktopNotifPermission === 'default' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                          {pick('Chưa cấp quyền', 'Needed', '需授权')}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {desktopNotifPermission === 'denied'
                        ? pick(
                            'Mở cài đặt trình duyệt (biểu tượng ổ khóa trên thanh địa chỉ) và chuyển Thông báo sang Cho phép.',
                            'Open browser site settings (lock icon in address bar) and set Notifications to Allow.',
                            '请点击地址栏锁图标并在网站设置中将“通知”改为“允许”。'
                          )
                        : pick(
                            'Nhận thông báo nổi khi có tin nhắn mới lúc bạn đang xem tab khác.',
                            'Get pop-up alerts for new messages while browsing other tabs.',
                            '切换至其他标签页时也能弹出新消息通知。'
                          )}
                    </p>
                  </div>

                  {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={desktopNotifEnabled}
                      onClick={() => {
                        const next = !desktopNotifEnabled;
                        setDesktopNotificationsEnabled(next);
                        setDesktopNotifEnabled(next);
                      }}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${desktopNotifEnabled ? 'bg-emerald-500' : 'bg-slate-700'}`}>
                        <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${desktopNotifEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </span>
                    </button>
                  )}
                </div>

                {desktopNotifPermission === 'default' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const perm = await requestNotificationPermission();
                      setDesktopNotifPermission(perm);
                      if (perm === 'granted') {
                        setDesktopNotificationsEnabled(true);
                        setDesktopNotifEnabled(true);
                        sendDesktopMessageNotification({
                          senderName: 'ClSend',
                          text: pick(
                            'Đã bật thông báo nổi khi xem tab khác.',
                            'Background corner alerts enabled.',
                            '后台弹窗通知已开启。'
                          ),
                        });
                      }
                    }}
                    className="w-full h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    {pick('Cấp quyền thông báo ngay', 'Allow notifications', '立即开启通知权限')}
                  </button>
                )}

                {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && desktopNotifEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      sendDesktopMessageNotification({
                        senderName: 'ClSend',
                        text: pick(
                          'Thông báo hoạt động tốt! Tin nhắn mới sẽ hiện tại đây.',
                          'Notifications work! New messages will appear here.',
                          '通知正常！新消息将显示在这里。'
                        ),
                      });
                    }}
                    className="w-full h-10 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    {pick('Thử gửi thông báo', 'Test notification', '测试通知')}
                  </button>
                )}
              </div>

              {/* Receive Shield Toggle & Blocked Devices */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-1.5">
                      {guardMode === 'verified_only' ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span>{pick('Khiên: Chỉ nick xác minh', 'Shield: Verified only', '防护：仅已验证')}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {pick('Chặn tệp gửi từ tài khoản Khách ẩn danh.', 'Blocks transfers from anonymous Guest accounts.', '拦截来自匿名访客账号的文件传输。')}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={guardMode === 'verified_only'}
                    onClick={() => setGuardMode(guardMode === 'verified_only' ? 'standard' : 'verified_only')}
                    className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                  >
                    <span className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${guardMode === 'verified_only' ? 'bg-emerald-500' : 'bg-slate-700'}`}>
                      <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${guardMode === 'verified_only' ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>
                </div>

                {blockedPeers.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-800 space-y-2">
                    <div className="text-[11px] font-semibold text-rose-300 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5" />
                      <span>{pick('Thiết bị đã chặn ({count})', 'Blocked devices ({count})', '已屏蔽设备 ({count})').replace('{count}', String(blockedPeers.length))}</span>
                    </div>
                    <div className="space-y-1.5">
                      {blockedPeers.map((bp) => (
                        <div key={bp.uid} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800">
                          <span className="text-xs text-slate-200 truncate">{bp.deviceName || bp.name}</span>
                          <button
                            type="button"
                            onClick={() => unblockPeer(bp.uid)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-300 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>{pick('Bỏ chặn', 'Unblock', '解除')}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Username Card */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-400">{pick('Tên tài khoản', 'Username', '用户名')}</div>
                  <div className="text-sm font-mono font-bold text-white truncate mt-0.5">@{displayUsername}</div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUsername}
                  className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer"
                >
                  {copiedUsername ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedUsername ? t('settings.copied', 'Đã chép') : t('settings.copy', 'Chép')}</span>
                </button>
              </div>

              {/* Phone Linking */}
              <form onSubmit={handleLinkPhoneSubmit} className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Phone className="w-4 h-4 text-emerald-400" />
                    <span>{pick('Số điện thoại liên kết', 'Linked Phone', '绑定手机号')}</span>
                  </div>
                  {currentLinkedPhone && (
                    <span className="text-xs font-semibold text-emerald-400">
                      {pick('Đã lưu', 'Saved', '已绑定')}
                    </span>
                  )}
                </div>
                {phoneLinkError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{phoneLinkError}</span>
                  </div>
                )}
                {phoneLinkSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{phoneLinkSuccess}</span>
                  </div>
                )}
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="09xx xxx xxx / +84..."
                  className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={isLinkingPhone}
                  className="w-full h-11 rounded-xl bg-emerald-600/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
                >
                  {isLinkingPhone ? '...' : pick('Lưu Số Điện Thoại', 'Save Phone Number', '保存手机号')}
                </button>
              </form>

              {/* Email / Gmail + OTP Verification (Full-width directly below Phone, OTP popup modal) */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Mail className="w-4 h-4 text-sky-400" />
                    <span>{pick('Email / Gmail & Xác thực OTP', 'Email / Gmail & OTP', '邮箱 / Gmail 与 OTP 验证')}</span>
                  </div>
                  {isEmailFullyVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {t('settings.email_verified_badge')}
                    </span>
                  ) : isLinkedEmail ? (
                    <span className="text-[11px] font-semibold text-sky-400">
                      {t('settings.email_linked_badge')}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-amber-400">
                      {t('settings.email_unverified_badge')}
                    </span>
                  )}
                </div>

                {linkEmailError && !isOtpSent && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{linkEmailError}</span>
                  </div>
                )}
                {linkEmailSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{linkEmailSuccess}</span>
                  </div>
                )}

                {isEmailFullyVerified && !isEditingLinkedEmail ? (
                  <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/25 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-400">{t('settings.secure_email_label')}</div>
                      <div className="text-xs font-mono font-bold text-emerald-300 truncate mt-0.5">{linkEmailInput}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEditingLinkedEmail(true)}
                      className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {t('settings.change_email')}
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendEmailOtp();
                    }}
                    className="space-y-2.5"
                  >
                    <input
                      type="email"
                      value={linkEmailInput}
                      onChange={(e) => setLinkEmailInput(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono outline-none focus:border-emerald-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isSendingOtp}
                        className="flex-1 h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
                      >
                        {isSendingOtp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                        <span>{isSendingOtp ? t('settings.sending_otp') : pick('Liên kết', 'Link', '绑定')}</span>
                      </button>
                      {isEditingLinkedEmail && (
                        <button
                          type="button"
                          onClick={() => setIsEditingLinkedEmail(false)}
                          className="h-11 px-4 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                        >
                          {t('settings.cancel_btn')}
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              {/* Compact OTP Verification Modal on Mobile */}
              {isOtpSent && (
                <div
                  className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150"
                  onClick={handleCancelEmailOtp}
                >
                  <form
                    onSubmit={handleVerifyEmailOtp}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl p-5 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-white leading-tight">
                            {pick('Nhập mã xác thực OTP', 'Enter OTP Code', '输入 OTP 验证码')}
                          </h4>
                          <p className="text-[11px] text-slate-400 font-mono truncate max-w-[200px]">
                            {linkEmailInput.trim().toLowerCase()}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelEmailOtp}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-300 leading-relaxed bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                      {otpServerNote || t('settings.otp_sent_note').replace('{email}', linkEmailInput.trim().toLowerCase())}
                    </div>

                    {otpBackupCode && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-200">
                          {pick('Mã OTP dự phòng:', 'Backup OTP:', '备用 OTP：')}
                        </span>
                        <span className="font-mono font-black text-sm tracking-widest text-emerald-300 bg-slate-950 px-2.5 py-0.5 rounded border border-emerald-500/30">
                          {otpBackupCode}
                        </span>
                      </div>
                    )}

                    {linkEmailError && (
                      <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{linkEmailError}</span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 font-medium">{t('settings.enter_otp_label')}</span>
                        <span className={`inline-flex items-center gap-1 font-mono font-bold ${isOtpExpired ? 'text-rose-400' : 'text-amber-300'}`}>
                          <Clock className="w-3 h-3" />
                          {isOtpExpired ? pick('Hết hạn', 'Expired', '已过期') : formatOtpCountdown(otpTimeLeftSeconds)}
                        </span>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        maxLength={6}
                        value={otpCodeInput}
                        onChange={(e) => setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full h-12 px-3 bg-slate-950 border border-slate-700 rounded-xl text-center text-lg text-white font-mono tracking-[0.35em] font-bold outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isVerifyingOtp || isOtpExpired || otpCodeInput.trim().length !== 6}
                        className="flex-1 h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isVerifyingOtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isVerifyingOtp ? t('settings.verifying_btn') : t('settings.verify_and_link_btn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSendEmailOtp}
                        disabled={isSendingOtp}
                        className="h-11 px-3.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isSendingOtp ? '...' : t('settings.resend_otp_btn')}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Change Password */}
              {!isSocialOnlyAccount && (
                <form onSubmit={handleChangePasswordSubmit} className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    <span>{pick('Đổi Mật Khẩu', 'Change Password', '修改密码')}</span>
                  </div>
                  {passwordError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-300 text-xs">{passwordError}</div>
                  )}
                  {passwordSuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 text-xs">{passwordSuccess}</div>
                  )}
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={pick('Mật khẩu cũ', 'Current password', '当前密码')}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={pick('Mật khẩu mới', 'New password', '新密码')}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder={pick('Nhập lại mật khẩu mới', 'Confirm new password', '确认新密码')}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={isUpdatingPassword}
                    className="w-full h-11 rounded-xl bg-amber-500/20 border border-amber-500/35 text-amber-300 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
                  >
                    {pick('Cập Nhật Mật Khẩu', 'Update Password', '更新密码')}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ======================= SESSIONS SUB-PAGE ======================= */}
          {screen === 'sessions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {pick('Thiết bị ({count})', 'Devices ({count})', '设备 ({count})').replace('{count}', String(sessions.length))}
                </div>
                <button
                  type="button"
                  onClick={fetchSessions}
                  disabled={isLoadingSessions}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSessions ? 'animate-spin' : ''}`} />
                  <span>{t('settings.refresh', 'Làm mới')}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {sessions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    {isLoadingSessions
                      ? pick('Đang tải danh sách thiết bị...', 'Loading sessions...', '加载设备中...')
                      : t('settings.no_sessions', 'Chưa có dữ liệu phiên.')}
                  </div>
                ) : (
                  sessions.map((sess) => (
                    <div key={sess.id} className="min-h-[64px] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center shrink-0">
                          {renderDeviceIcon(sess.deviceType || 'laptop', 'w-4 h-4')}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{sess.deviceName}</div>
                          <div className="text-xs text-slate-400 truncate">
                            {sess.location || pick('Không rõ vị trí', 'Unknown location', '未知位置')} · {formatSessionTime(sess.loginAt)}
                          </div>
                        </div>
                      </div>
                      {sess.isCurrent ? (
                        <span className="text-xs font-bold text-emerald-400 shrink-0">
                          {t('settings.current_device', 'Máy này')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await logoutSession(sess.id);
                            await fetchSessions();
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-rose-500/15 text-rose-300 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          {t('settings.logout_session', 'Đăng xuất')}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {!showLogoutAllConfirm ? (
                <button
                  type="button"
                  onClick={() => setShowLogoutAllConfirm(true)}
                  className="w-full h-12 rounded-2xl bg-rose-600/15 border border-rose-500/35 text-rose-300 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('settings.logout_all_btn', 'Đăng xuất tất cả thiết bị')}</span>
                </button>
              ) : (
                <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 p-4 space-y-3">
                  <div className="text-xs text-rose-200 leading-relaxed">
                    {t(
                      'settings.logout_all_confirm_desc',
                      'Toàn bộ các phiên làm việc trên các máy khác sẽ bị đăng xuất ngay lập tức.'
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowLogoutAllConfirm(false)}
                      className="h-11 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      {t('settings.cancel_btn', 'Hủy')}
                    </button>
                    <button
                      type="button"
                      onClick={handleLogoutAllConfirm}
                      disabled={isLoggingOutAll}
                      className="h-11 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isLoggingOutAll ? '...' : t('settings.logout_all_btn', 'Xác nhận')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ======================= DEVELOPER MODE SUB-PAGE ======================= */}
          {screen === 'developer' && canAccessDevTab && (
            <DeveloperModePanel
              isDev={isDev}
              compact
              onAfterLock={() => setScreen('hub')}
            />
          )}
        </div>
      </div>
      )}

      <BadgePickerModal
        isOpen={isBadgeModalOpen}
        onClose={() => {
          setIsBadgeModalOpen(false);
          syncMobileSettingsRoute(screen, false);
        }}
        equippedBadgeId={equippedBadgeId}
        isDev={isDev}
        isWebAdmin={isWebAdmin}
        isVerified={isVerified}
        unlockedBadgeIds={unlockedBadgeIds}
        achievementStats={achievementStats}
        onSelectBadge={async (badge: ProfileBadgeDef | null) => {
          const nextId = badge ? badge.id : null;
          const nextLabel = badge ? getBadgeLabel(badge, currentLang) : customBadgeText;
          setEquippedBadgeId(nextId);
          if (badge) setCustomBadgeText(nextLabel);
          await updateSettings({
            equippedBadgeId: nextId,
            ...(badge ? { customBadgeText: nextLabel } : {}),
          });
          showQuickToast(
            badge
              ? pick('Đã trang bị huy hiệu!', 'Badge equipped!', '已装备徽章！')
              : pick('Đã gỡ huy hiệu', 'Badge removed', '已卸下徽章')
          );
        }}
      />
    </div>
  );
};
