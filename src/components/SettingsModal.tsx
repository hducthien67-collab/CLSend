import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth, getClientDeviceId } from '../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag } from '../context/LanguageContext';
import { auth } from '../firebase/config';
import { 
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
  Cpu, 
  Shuffle, 
  KeyRound, 
  Mail, 
  Copy, 
  CheckCircle2, 
  AlertCircle, 
  Radio, 
  Power, 
  ShieldCheck, 
  Camera, 
  Trash2, 
  HardDrive,
  Bell,
  Phone,
  Globe,
  Code2,
  Upload,
  Image as ImageIcon,
  Award,
  ChevronRight,
  Trophy,
  ShieldAlert,
  Ban,
  Unlock,
  Languages,
  ChevronDown
} from 'lucide-react';
import { LoginSession } from './types';
import { AVATAR_COLORS, getDeviceTypeInfo, generateDefaultDeviceName } from '../utils/device';
import { playReceiveSound } from '../utils/sound';
import { triggerIncomingChatMessageNotification } from '../utils/tabNotification';
import {
  requestNotificationPermission,
  getDesktopNotificationPermission,
  isDesktopNotificationsEnabled,
  setDesktopNotificationsEnabled,
  sendDesktopMessageNotification,
  DESKTOP_NOTIFY_CHANGE_EVENT,
  DesktopNotificationPermissionState,
} from '../utils/desktopNotification';
import { getPwaStorageEstimate, cleanAllPwaCachesAndBloat, StorageEstimateInfo } from '../utils/pwaStorageCleaner';
import { processProfileImageFile, ProfileMediaTarget } from '../utils/profileMedia';

import { isDevUser } from '../utils/devModeration';
import { useLocalDevMode } from '../utils/localDevMode';
import { DeveloperModePanel } from './DeveloperModePanel';
import { MobileSettingsView } from './mobile/MobileSettingsView';
import { BadgePickerModal } from './BadgePickerModal';
import { AchievementsShowcase } from './AchievementsShowcase';
import { UserBadgeTag, getBadgeLabel, resolveEffectiveBadge, ProfileBadgeDef, PROFILE_BADGES } from '../utils/badges';
import { useAchievements } from '../context/AchievementContext';
import { usePeerSafety } from '../utils/peerSafety';
import { MessageTranslationPreview } from './MessageTranslationPreview';

import { pushPageRoute } from '../utils/urlRoute';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRules?: () => void;
  onOpenDevConsole?: () => void;
  onOpenDevPage?: () => void;
  onOpenAchievementsPage?: () => void;
  basePage?: string;
  initialTab?: string;
  initialBadgePickerOpen?: boolean;
  showDataChannelAvatars?: boolean;
  forceMobileLayout?: boolean;
}

type SettingsTab = 'account' | 'appearance' | 'notifications' | 'achievements' | 'developer';

function normalizeDesktopSettingsTab(raw?: string): SettingsTab {
  if (raw === 'appearance' || raw === 'profile') return 'appearance';
  if (raw === 'notifications' || raw === 'security' || raw === 'sessions') return 'notifications';
  if (raw === 'developer') return 'developer';
  return 'account';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ 
  isOpen, 
  onClose, 
  onOpenRules, 
  onOpenDevConsole,
  onOpenDevPage,
  onOpenAchievementsPage,
  basePage = 'send',
  initialTab,
  initialBadgePickerOpen = false,
  forceMobileLayout = false,
}) => {
  const [isSmallScreen, setIsSmallScreen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = () => setIsSmallScreen(mq.matches);
    handleChange();
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);
  const { 
    currentUser, 
    userProfile, 
    settings, 
    updateSettings, 
    logout,
    changePassword,
    updateDisplayName,
    linkEmail,
    linkPhoneNumber,
    linkWithGoogleAccount,
    sendEmailVerificationCode,
    verifyEmailCodeAndLink,
    getLoginSessions,
    logoutSession,
    logoutAllDevices,
  } = useAuth();
  const { t, currentLang, setLanguage, messageLang, hasCustomMessageLang, setMessageLang, languages } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);
  
  // Tab Management
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => normalizeDesktopSettingsTab(initialTab));
  const [isMessageLangExpanded, setIsMessageLangExpanded] = useState(false);
  const activeMessageLangObj = useMemo(
    () => languages.find((l) => l.code === messageLang) || languages[0],
    [languages, messageLang]
  );
  const isDev = isDevUser(currentUser?.email);
  const { isWebAdmin, isVerified, unlockedBadgeIds, achievementStats, unlocked100Count } = useAchievements();
  const { canAccessDevTab } = useLocalDevMode(isDev);
  const { blockedPeers, guardMode, setGuardMode, unblockPeer } = usePeerSafety();

  const syncSettingsRoute = (tab: SettingsTab, badgeOpen = false) => {
    const tabSeg = tab === 'notifications' ? 'security' : tab;
    const segs = [basePage || 'send', 'settings', tabSeg];
    if (badgeOpen) segs.push('badges');
    pushPageRoute(segs);
  };

  const handleSelectSettingsTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    syncSettingsRoute(tab, false);
  };

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(normalizeDesktopSettingsTab(initialTab));
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen && initialBadgePickerOpen) {
      setIsBadgeModalOpen(true);
    }
  }, [isOpen, initialBadgePickerOpen]);

  useEffect(() => {
    if (activeTab === 'developer' && !canAccessDevTab) {
      setActiveTab('account');
    }
  }, [activeTab, canAccessDevTab]);

  // Device & Preference Form States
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
  
  // Profile & Appearance Form States
  const [avatarColor, setAvatarColor] = useState(settings.avatarColor);
  const [customBadgeText, setCustomBadgeText] = useState<string>(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
  const [customBio, setCustomBio] = useState<string>(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed file transfer.', '随时准备高速收发文件。'));
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | undefined>(settings.customAvatarUrl);
  const [customBannerUrl, setCustomBannerUrl] = useState<string | undefined>(settings.bannerUrl);
  const [equippedBadgeId, setEquippedBadgeId] = useState<string | null>(settings.equippedBadgeId ?? userProfile?.equippedBadgeId ?? null);
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(Boolean(initialBadgePickerOpen));
  const [activeDropZone, setActiveDropZone] = useState<'avatar' | 'banner' | 'avatar-card' | 'banner-card' | null>(null);
  const [isDraggingOverSettings, setIsDraggingOverSettings] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState<ProfileMediaTarget | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Account & Security States
  const rawUsername = userProfile?.username || (currentUser?.email?.includes('@cloudsend.local') ? currentUser.email.split('@')[0] : (currentUser?.displayName || ''));
  const [copiedUsername, setCopiedUsername] = useState(false);

  // Change Password States
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Display Name States
  const [editDisplayName, setEditDisplayName] = useState(userProfile?.displayName || currentUser?.displayName || '');
  const [isUpdatingDisplayName, setIsUpdatingDisplayName] = useState(false);
  const [displayNameSuccess, setDisplayNameSuccess] = useState<string | null>(null);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);

  // Gmail Verification & Linking
  const isGoogleUser = Boolean(
    auth.currentUser?.providerData?.some((p: any) => p.providerId === 'google.com')
  );
  const isLinkedEmail = Boolean(currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_'));
  const isEmailFullyVerified = Boolean(userProfile?.isEmailVerified || (isLinkedEmail && userProfile?.linkedEmail));
  const [linkEmailInput, setLinkEmailInput] = useState(isLinkedEmail ? (currentUser?.email || userProfile?.linkedEmail || '') : '');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpExpiresTimestamp, setOtpExpiresTimestamp] = useState<number | null>(null);
  const [otpTimeLeftSeconds, setOtpTimeLeftSeconds] = useState<number>(0);
  const [isOtpExpired, setIsOtpExpired] = useState(false);
  const [isEditingLinkedEmail, setIsEditingLinkedEmail] = useState(false);
  const [linkEmailSuccess, setLinkEmailSuccess] = useState<string | null>(null);
  const [linkEmailError, setLinkEmailError] = useState<string | null>(null);
  const [isLinkingEmailDirect, setIsLinkingEmailDirect] = useState(false);

  // Phone Number Linking
  const currentLinkedPhone = userProfile?.phone || userProfile?.linkedPhone || userProfile?.phoneNumber || currentUser?.phone || '';
  const [phoneInput, setPhoneInput] = useState(currentLinkedPhone);
  const [isLinkingPhone, setIsLinkingPhone] = useState(false);
  const [phoneLinkSuccess, setPhoneLinkSuccess] = useState<string | null>(null);
  const [phoneLinkError, setPhoneLinkError] = useState<string | null>(null);

  // Storage Cache Cleaner State
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [isCleaningStorage, setIsCleaningStorage] = useState(false);
  const [storageCleanSuccess, setStorageCleanSuccess] = useState<string | null>(null);

  // Login Sessions State
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);

  // Logout States
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [showLogoutAllConfirm, setShowLogoutAllConfirm] = useState(false);

  // Pairing Code
  const [copiedPairingCode, setCopiedPairingCode] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>(() => {
    return typeof window !== 'undefined' ? getClientDeviceId() : '';
  });

  const pairingCode = useMemo(() => {
    if (!currentDeviceId) return '------';
    return currentDeviceId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  }, [currentDeviceId]);

  useEffect(() => {
    if (isOpen) {
      setDeviceName(settings.deviceName);
      setAvatarColor(settings.avatarColor);
      setAutoAccept(settings.autoAccept);
      setSoundEnabled(settings.soundEnabled);
      setCustomBadgeText(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
      setCustomBio(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed file transfer.', '随时准备高速收发文件。'));
      setCustomAvatarUrl(settings.customAvatarUrl);
      setCustomBannerUrl(settings.bannerUrl);
      setEquippedBadgeId(settings.equippedBadgeId ?? userProfile?.equippedBadgeId ?? null);
      setEditDisplayName(userProfile?.displayName || currentUser?.displayName || '');
      setLinkEmailInput(isLinkedEmail ? (currentUser?.email || userProfile?.linkedEmail || '') : '');
      setPhoneInput(currentLinkedPhone);
      setLinkEmailError(null);
      setLinkEmailSuccess(null);
      setPhoneLinkError(null);
      setPhoneLinkSuccess(null);
      setMediaError(null);
      setActiveDropZone(null);
      setIsDraggingOverSettings(false);
      getPwaStorageEstimate().then(setStorageInfo).catch(() => {});
    }
  }, [isOpen, settings, currentUser, userProfile, isLinkedEmail, currentLinkedPhone]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const clearDragState = () => {
      setIsDraggingOverSettings(false);
      setActiveDropZone(null);
    };
    window.addEventListener('dragend', clearDragState);
    window.addEventListener('drop', clearDragState);
    return () => {
      window.removeEventListener('dragend', clearDragState);
      window.removeEventListener('drop', clearDragState);
    };
  }, [isOpen]);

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

  const handleLogoutSession = async (sessionId: string) => {
    await logoutSession(sessionId);
    await fetchSessions();
  };

  useEffect(() => {
    if (isOpen && activeTab === 'notifications') {
      fetchSessions();
    }
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOtpSent || !otpExpiresTimestamp) return;

    const updateTimer = () => {
      const now = Date.now();
      const diffMs = otpExpiresTimestamp - now;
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
    setMediaError(null);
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
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } catch (err: any) {
      setMediaError(
        err?.message ||
          pick(
            'Không thể xử lý tệp ảnh này. Vui lòng thử ảnh PNG, JPG, WebP hoặc GIF khác.',
            'Could not process this image file. Please try another PNG, JPG, WebP or GIF.',
            '无法处理该图片文件，请尝试其他 PNG、JPG、WebP 或 GIF。'
          )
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

  const handleCleanStorage = async () => {
    setIsCleaningStorage(true);
    setStorageCleanSuccess(null);
    try {
      const { freedMb } = await cleanAllPwaCachesAndBloat();
      const updated = await getPwaStorageEstimate();
      setStorageInfo(updated);
      setStorageCleanSuccess(
        pick('Đã giải phóng {size} bộ nhớ đệm.', 'Freed {size} of cache storage.', '已释放 {size} 缓存空间。').replace(
          '{size}',
          freedMb > 0 ? `${freedMb} MB` : pick('toàn bộ', 'all', '全部')
        )
      );
      setTimeout(() => setStorageCleanSuccess(null), 3500);
    } catch (e: any) {
      console.warn('Storage clean error:', e);
    } finally {
      setIsCleaningStorage(false);
    }
  };

  const handleSave = async () => {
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
      } catch {
        // ignore
      }
    }
    setIsSaving(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2200);
  };

  const handleCopyPairingCode = () => {
    if (!pairingCode) return;
    navigator.clipboard.writeText(pairingCode);
    setCopiedPairingCode(true);
    setTimeout(() => setCopiedPairingCode(false), 2000);
  };

  const handleRegeneratePairingCode = () => {
    const newId = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
    localStorage.setItem('cloudsend_client_device_id', newId);
    setCurrentDeviceId(newId);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleRandomizeDeviceName = () => {
    const newName = generateDefaultDeviceName(settings.deviceType);
    setDeviceName(newName);
    setEditDisplayName(newName);
  };

  const handleCopyUsername = () => {
    if (rawUsername) {
      navigator.clipboard.writeText(rawUsername);
      setCopiedUsername(true);
      setTimeout(() => setCopiedUsername(false), 2000);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError(pick('Vui lòng nhập mật khẩu hiện tại.', 'Please enter your current password.', '请输入当前密码。'));
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError(pick('Mật khẩu mới phải có ít nhất 6 ký tự.', 'New password must be at least 6 characters.', '新密码至少需要 6 个字符。'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(pick('Mật khẩu xác nhận mới không khớp.', 'New confirm password does not match.', '两次输入的新密码不一致。'));
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(pick('Đổi mật khẩu tài khoản thành công!', 'Password updated successfully!', '账号密码修改成功！'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => setPasswordSuccess(null), 3000);
    } catch (err: any) {
      setPasswordError(err?.message || pick('Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu cũ.', 'Failed to update password. Please verify your current password.', '无法修改密码，请检查当前密码是否正确。'));
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDirectLogout = async () => {
    setIsLoggingOut(true);
    onClose();
    await logout();
  };

  const deviceInfo = getDeviceTypeInfo(settings.deviceType, currentLang);

  const renderCurrentDeviceIcon = (sizeClass = 'w-4 h-4') => {
    switch (settings.deviceType) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-emerald-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-emerald-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  const renderDeviceIconByType = (type: string, sizeClass = 'w-4 h-4') => {
    switch (type) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-emerald-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-amber-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  const handleLinkPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneLinkError(null);
    setPhoneLinkSuccess(null);
    setIsLinkingPhone(true);
    try {
      const saved = await linkPhoneNumber(phoneInput);
      setPhoneInput(saved);
      setPhoneLinkSuccess(pick('Đã liên kết SĐT {val} thành công!', 'Linked phone {val} successfully!', '已成功绑定手机号 {val}！').replace('{val}', saved));
      setTimeout(() => setPhoneLinkSuccess(null), 4000);
    } catch (err: any) {
      setPhoneLinkError(err?.message || pick('Không thể liên kết số điện thoại.', 'Unable to link phone number.', '无法绑定手机号。'));
    } finally {
      setIsLinkingPhone(false);
    }
  };

  const handleLinkEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkEmailError(null);
    setLinkEmailSuccess(null);
    setIsLinkingEmailDirect(true);
    try {
      await linkEmail(linkEmailInput);
      setLinkEmailSuccess(pick('Đã liên kết Email {val} thành công!', 'Linked Email {val} successfully!', '已成功绑定邮箱 {val}！').replace('{val}', linkEmailInput.trim().toLowerCase()));
      setTimeout(() => setLinkEmailSuccess(null), 4000);
    } catch (err: any) {
      setLinkEmailError(err?.message || pick('Không thể liên kết Email.', 'Unable to link email.', '无法绑定邮箱。'));
    } finally {
      setIsLinkingEmailDirect(false);
    }
  };

  const handleLinkGoogleSubmit = async () => {
    setLinkEmailError(null);
    setLinkEmailSuccess(null);
    setIsLinkingEmailDirect(true);
    try {
      const res = await linkWithGoogleAccount();
      if (res?.email) {
        setLinkEmailInput(res.email);
        setLinkEmailSuccess(pick('Đã đồng bộ Google ({val}) thành công!', 'Synced Google ({val}) successfully!', '已成功同步 Google ({val})！').replace('{val}', res.email));
        setTimeout(() => setLinkEmailSuccess(null), 4000);
      }
    } catch (err: any) {
      setLinkEmailError(err?.message || pick('Không thể liên kết Google.', 'Unable to link Google account.', '无法绑定 Google 账号。'));
    } finally {
      setIsLinkingEmailDirect(false);
    }
  };

  const formatSessionTime = (isoString?: string) => {
    if (!isoString) return pick('Vừa xong', 'Just now', '刚刚');
    try {
      const d = new Date(isoString);
      return d.toLocaleString(getLocaleTag(currentLang), {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return isoString;
    }
  };

  if (!isOpen) return null;

  if (forceMobileLayout || isSmallScreen) {
    return (
      <MobileSettingsView
        isOpen={isOpen}
        onClose={onClose}
        onOpenRules={onOpenRules}
        onOpenDevConsole={onOpenDevConsole}
        onOpenDevPage={onOpenDevPage}
        onOpenAchievementsPage={onOpenAchievementsPage}
        basePage={basePage}
        initialScreen={initialTab}
        initialBadgePickerOpen={initialBadgePickerOpen}
      />
    );
  }

  const displayName = userProfile?.displayName || currentUser?.displayName || pick('Người dùng ClSend', 'ClSend User', 'ClSend 用户');
  const displayUsername = rawUsername || 'hducthien';
  const displayAvatar = customAvatarUrl || currentUser?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
      onDragEnter={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (activeTab === 'appearance') {
          setIsDraggingOverSettings(true);
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingOverSettings(false);
          setActiveDropZone(null);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOverSettings(false);
        setActiveDropZone(null);
      }}
    >
      
      {/* Main Settings Frame Modal */}
      <div 
        id="settings-modal-card"
        data-modal-drop-boundary="true"
        className={`relative w-full ${activeTab === 'achievements' ? 'max-w-6xl' : 'max-w-5xl'} h-[86vh] min-h-[480px] md:min-h-[620px] max-h-[90vh] bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 flex flex-col md:flex-row overflow-hidden z-10`}
      >
        
        {/* NÚT THOÁT Ở TRÊN GÓC PHẢI */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <span>{t('settings.close_btn')}</span>
          <X className="w-4 h-4" />
        </button>

        {/* CỘT BÊN TRÁI (SIDEBAR) */}
        <aside className="w-full md:w-72 bg-slate-950 p-5 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col justify-between shrink-0 md:h-full">
          <div>
            {/* Góc trên trái: Ảnh đại diện + Tên hiển thị & Username đặt SÁT BÊN CẠNH avatar */}
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-800">
              <img
                src={displayAvatar}
                alt={displayName}
                className="w-10 h-10 rounded-full object-cover border border-slate-700 shadow-sm shrink-0 bg-slate-800"
              />
              <div className="min-w-0 text-left">
                <h3 className="font-semibold text-sm text-white truncate leading-snug">
                  {displayName}
                </h3>
                <p className="text-xs text-slate-400 truncate leading-none mt-0.5 font-mono">
                  @{displayUsername}
                </p>
              </div>
            </div>

            {/* 3 nút chuyển tab ở bên dưới */}
            <nav className="mt-4 space-y-1.5">
              <button
                type="button"
                onClick={() => handleSelectSettingsTab('account')}
                className={`w-full flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'account'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{t('settings.tab_account')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectSettingsTab('appearance')}
                className={`w-full flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'appearance'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span>{t('settings.tab_appearance')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectSettingsTab('notifications')}
                className={`w-full flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'notifications'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>{t('settings.tab_security')}</span>
              </button>

              <button
                id="settings-tab-achievements"
                type="button"
                onClick={() => {
                  if (onOpenAchievementsPage) {
                    onClose();
                    onOpenAchievementsPage();
                  } else {
                    handleSelectSettingsTab('achievements');
                  }
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'achievements'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span className="truncate">{pick('Thành tựu', 'Achievements', '成就')}</span>
                </div>
                <span className={`text-[11px] font-mono tabular-nums shrink-0 ${
                  activeTab === 'achievements' ? 'text-emerald-100' : 'text-slate-500'
                }`}>
                  {unlocked100Count}/100
                </span>
              </button>

              {canAccessDevTab && (
                <button
                  id="settings-tab-developer"
                  type="button"
                  onClick={() => handleSelectSettingsTab('developer')}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                    activeTab === 'developer'
                      ? 'bg-emerald-600 text-white shadow-sm font-bold'
                      : 'text-emerald-300/90 hover:bg-emerald-500/15 hover:text-emerald-200 border border-emerald-500/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Code2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">{pick('Chế độ Nhà phát triển', 'Developer Mode', '开发者模式')}</span>
                  </div>
                  <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                    activeTab === 'developer' ? 'bg-black/25 text-white' : 'bg-emerald-500/15 text-emerald-300'
                  }`}>
                    {isDev ? 'DEV' : 'LOCAL'}
                  </span>
                </button>
              )}
            </nav>
          </div>

          {/* Footer inside sidebar with Save button */}
          <div className="pt-4 border-t border-slate-800 flex flex-col gap-2">
            {savedSuccess && (
              <span className="text-emerald-400 font-bold text-[11px] animate-in fade-in flex items-center gap-1 justify-center">
                <Check className="w-3.5 h-3.5" /> {t('settings.save_success_toast')}
              </span>
            )}
            <button
              id="save-settings-btn"
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 stroke-[3]" />}
              <span>{t('settings.save_changes_btn')}</span>
            </button>
          </div>
        </aside>

        {/* NỘI DUNG TƯƠNG ỨNG CỦA CÁC TAB PHÍA BÊN PHẢI */}
        <main className={activeTab === 'achievements' ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'flex-1 min-h-0 p-6 md:p-8 overflow-y-auto no-scrollbar space-y-5'}>
          
          {/* TAB 1: TÀI KHOẢN & THIẾT BỊ */}
          {activeTab === 'account' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-emerald-400" />
                  <span>{pick('Cài đặt Tài khoản & Thiết bị', 'Account & Device Settings', '账号与设备设置')}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">{pick('Quản lý tên thiết bị, mã ghép nối và tùy chọn truyền tệp.', 'Manage device name, pairing code and transfer preferences.', '管理设备名称、配对码与传输偏好设置。')}</p>
              </div>

              {/* Tên Thiết Bị */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white">{t('settings.device_name_label')}</label>
                  <button
                    type="button"
                    onClick={handleRandomizeDeviceName}
                    className="text-[11px] text-slate-400 hover:text-emerald-400 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>{pick('Tên ngẫu nhiên', 'Random name', '随机名称')}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDeviceName(val);
                    setEditDisplayName(val);
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              {/* Phần cứng & Ghép nối */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    {renderCurrentDeviceIcon('w-4 h-4')}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{deviceInfo.label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{deviceInfo.description}</div>
                  </div>
                </div>

                <div className="bg-slate-950/60 border border-emerald-500/30 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">{pick('Mã Ghép Nối PIN', 'Pairing PIN Code', '配对 PIN 码')}</div>
                    <div className="text-xs font-mono font-black text-emerald-400 tracking-wider mt-0.5">#{pairingCode}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPairingCode}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    {copiedPairingCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPairingCode ? pick('Đã chép', 'Copied', '已复制') : pick('Chép', 'Copy', '复制')}</span>
                  </button>
                </div>
              </div>

              {/* Tùy chọn hoạt động */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">{t('settings.auto_accept_title')}</div>
                    <div className="text-[10px] text-slate-400">{t('settings.auto_accept_desc')}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoAccept}
                    onChange={(e) => setAutoAccept(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 cursor-pointer"
                  />
                </label>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                      {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
                      <span>{t('settings.sound_title')}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{t('settings.sound_desc')}</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => playReceiveSound()}
                      className="px-3 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    >
                      {pick('Thử chuông', 'Test sound', '试听')}
                    </button>
                    <input
                      type="checkbox"
                      checked={soundEnabled}
                      onChange={(e) => setSoundEnabled(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Khiên: Chỉ nhận từ nick xác minh */}
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                        guardMode === 'verified_only'
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}>
                        {guardMode === 'verified_only' ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <ShieldAlert className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">
                          {pick('Khiên: Chỉ nick xác minh', 'Shield: Verified accounts only', '防护：仅接收已验证账号')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {pick(
                            'Chặn tệp và yêu cầu gửi từ tài khoản Khách ẩn danh (luôn tự động lọc .exe/.apk nguy hiểm)',
                            'Block transfers from anonymous Guest accounts (dangerous .exe/.apk files are always blocked)',
                            '屏蔽匿名访客账号的传输请求（始终自动拦截危险 .exe/.apk 文件）'
                          )}
                        </div>
                      </div>
                    </div>
                    <input
                      id="settings-verified-shield-toggle"
                      type="checkbox"
                      checked={guardMode === 'verified_only'}
                      onChange={(e) => setGuardMode(e.target.checked ? 'verified_only' : 'standard')}
                      className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 cursor-pointer shrink-0"
                    />
                  </label>

                  {blockedPeers.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-rose-300 flex items-center gap-1.5">
                          <Ban className="w-3.5 h-3.5" />
                          {pick('Đã chặn ({count} thiết bị)', 'Blocked ({count} devices)', '已屏蔽 ({count} 台设备)').replace('{count}', String(blockedPeers.length))}
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {blockedPeers.map((bp) => (
                          <div
                            key={bp.uid}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800"
                          >
                            <span className="text-[11px] text-slate-200 truncate">
                              {bp.deviceName || bp.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => unblockPeer(bp.uid)}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" />
                              <span>{pick('Bỏ chặn', 'Unblock', '解除屏蔽')}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Bộ nhớ đệm PWA */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-400 flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">{pick('Bộ nhớ đệm PWA', 'PWA Cache Storage', 'PWA 缓存空间')} ({storageInfo ? `${storageInfo.usageMb} MB` : pick('Đang đo...', 'Calculating...', '正在检测...')})</div>
                    <div className="text-[10px] text-slate-400">{storageCleanSuccess || pick('Dọn dẹp tệp đệm tạm để giải phóng dung lượng máy', 'Clean temporary caches to free up device storage', '清理临时缓存以释放设备存储空间')}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCleanStorage}
                  disabled={isCleaningStorage}
                  className="px-3 py-1.5 rounded-lg bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{pick('Dọn dẹp', 'Clean', '清理')}</span>
                </button>
              </div>

              {/* Ngôn ngữ giao diện / Language */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white">{t('settings.language')}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">{t('settings.language_desc')}</span>
                </div>
                <div translate="no" className="notranslate grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setLanguage(lang.code)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        currentLang === lang.code
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-sm'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>{lang.flag}</span>
                      <span className="truncate">{lang.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Nút Ngôn ngữ tin nhắn + Xem trước bản dịch động (GIF-style preview) */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl overflow-hidden">
                <button
                  id="settings-message-language-btn"
                  type="button"
                  onClick={() => setIsMessageLangExpanded((prev) => !prev)}
                  className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-900/60 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-400 flex items-center justify-center shrink-0">
                      <Languages className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                        <span>{pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言')}</span>
                        <span className="text-[11px] font-semibold text-emerald-300">
                          {activeMessageLangObj.flag} {activeMessageLangObj.name}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {hasCustomMessageLang
                          ? pick(
                              'Nhấn để tùy chỉnh ngôn ngữ dịch tin nhắn & xem trước trực tiếp',
                              'Click to customize message translation language & view live preview',
                              '点击自定义消息翻译语言并查看实时预览'
                            )
                          : pick(
                              'Đang đồng bộ theo ngôn ngữ giao diện · Nhấn để tùy chỉnh riêng & xem trước',
                              'Synced with UI language · Click to customize & preview',
                              '与界面语言同步 · 点击自定义并预览'
                            )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline text-[10px] font-semibold text-sky-300">
                      {isMessageLangExpanded
                        ? pick('Thu gọn', 'Collapse', '收起')
                        : pick('Tùy chỉnh', 'Customize', '自定义')}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        isMessageLangExpanded ? 'rotate-180 text-emerald-400' : ''
                      }`}
                    />
                  </div>
                </button>

                {isMessageLangExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-800/80 space-y-3 animate-in fade-in duration-150">
                    {/* GIF-style live animated chat translation preview */}
                    <MessageTranslationPreview targetLang={messageLang} uiLang={currentLang} />

                    {/* Sync with UI language toggle */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-semibold text-slate-300">
                        {pick('Chọn ngôn ngữ hiển thị khi dịch tin nhắn:', 'Select target language for translated messages:', '选择消息翻译显示语言：')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMessageLang(null)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 ${
                          !hasCustomMessageLang
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
                        }`}
                      >
                        {pick('Theo ngôn ngữ giao diện', 'Match UI language', '跟随界面语言')}
                      </button>
                    </div>

                    <div translate="no" className="notranslate grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                      {languages.map((lang) => {
                        const isSelected = messageLang === lang.code;
                        return (
                          <button
                            key={`msg_lang_${lang.code}`}
                            type="button"
                            onClick={() => setMessageLang(lang.code)}
                            className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            <span>{lang.flag}</span>
                            <span className="truncate">{lang.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* TAB 2: HỒ SƠ & GIAO DIỆN */}
          {activeTab === 'appearance' && (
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
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditDisplayName(val);
                        setDeviceName(val);
                      }}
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
                        await handleProfileMediaFile(droppedFile, 'avatar');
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
                          onChange={handleAvatarFileUpload}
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
                            onClick={() => { setCustomAvatarUrl(undefined); updateSettings({ customAvatarUrl: undefined }); }}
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
                          onClick={() => setAvatarColor(col)}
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
                        await handleProfileMediaFile(droppedFile, 'banner');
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
                          onChange={handleBannerFileUpload}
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
                            onClick={() => { setCustomBannerUrl(undefined); updateSettings({ bannerUrl: undefined }); }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold cursor-pointer"
                          >
                            {pick('Xóa', 'Remove', '移除')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                    {/* Nút mở kho 10 Huy hiệu trang bị */}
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
                        onClick={() => {
                          setIsBadgeModalOpen(true);
                          syncSettingsRoute(activeTab, true);
                        }}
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
                        onChange={(e) => setCustomBadgeText(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">{pick('Tiểu sử', 'Bio', '个人简介')}</label>
                      <textarea
                        rows={2}
                        value={customBio}
                        onChange={(e) => setCustomBio(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white resize-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Cột phải: Xem trước thẻ Profile Discord style (Frame kéo thả trực tiếp tách biệt Ảnh Bìa & Avatar) */}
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
                        {/* FRAME ẢNH BÌA (z-10, độc lập hoàn toàn với frame Avatar z-30) */}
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
                              await handleProfileMediaFile(droppedFile, 'banner');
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

                          {/* Nhãn hướng dẫn khung Ảnh Bìa khi rê chuột hoặc kéo thả */}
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

                        {/* Phần thân thẻ + FRAME ẢNH ĐẠI DIỆN (z-30 độc lập, nằm trên hẳn frame Ảnh Bìa) */}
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
                                await handleProfileMediaFile(droppedFile, 'avatar');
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

                              {/* Lớp overlay khung Avatar khi rê chuột hoặc kéo thả */}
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
          )}

          {/* TAB 3: THÔNG BÁO & BẢO MẬT */}
          {activeTab === 'notifications' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-emerald-400" />
                  <span>{pick('Cài đặt Thông báo & Bảo mật tài khoản', 'Notifications & Account Security', '通知与账号安全设置')}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">{pick('Quản lý thông báo góc màn hình, mật khẩu, Email / SĐT liên kết và phiên đăng nhập.', 'Manage OS corner notifications, password, linked Email / Phone and login sessions.', '管理桌面通知、密码、绑定邮箱/手机号及登录会话。')}</p>
              </div>

              {/* Thông báo nổi góc màn hình khi xem tab khác */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{pick('Thông báo nổi góc màn hình (khi xem tab khác)', 'Screen Corner Notifications (background tabs)', '桌面右下角弹窗通知（后台标签页）')}</span>
                      </h3>
                      {desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                          {desktopNotifEnabled
                            ? pick('Đã bật & Sẵn sàng', 'Enabled & Ready', '已开启就绪')
                            : pick('Đang tạm tắt', 'Paused', '已暂停')}
                        </span>
                      ) : desktopNotifPermission === 'denied' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                          {pick('Trình duyệt đang chặn', 'Blocked by browser', '已被浏览器拦截')}
                        </span>
                      ) : desktopNotifPermission === 'unsupported' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-medium">
                          {pick('Không hỗ trợ', 'Unsupported', '不支持')}
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                          {pick('Chưa cấp quyền', 'Permission needed', '需要授权')}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {desktopNotifPermission === 'denied'
                        ? pick(
                            'Bạn đã chặn thông báo trong trình duyệt. Hãy bấm biểu tượng ổ khóa / cài đặt cạnh thanh địa chỉ web để chuyển mục Thông báo sang Cho phép.',
                            'Notifications are blocked in browser settings. Click the lock/tune icon beside the address bar and set Notifications to Allow.',
                            '您已在浏览器中屏蔽通知。请点击地址栏左侧的锁/设置图标，将“通知”设为“允许”。'
                          )
                        : pick(
                            'Hiển thị khung thông báo của Windows / macOS ở góc dưới màn hình khi có tin nhắn mới lúc bạn đang mở tab khác (giữ tab ClSend mở nền hoặc cài ứng dụng).',
                            'Shows native Windows / macOS corner alerts for new messages while you browse other tabs (keep ClSend open in background or install the app).',
                            '当您在其他标签页浏览时，通过系统右下角弹出新消息提醒（请保持 ClSend 后台开启或安装桌面应用）。'
                          )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && desktopNotifEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          sendDesktopMessageNotification({
                            senderName: 'ClSend',
                            text: pick(
                              'Thông báo góc màn hình hoạt động bình thường! Tin nhắn mới sẽ hiện tại đây.',
                              'Corner notification works! Incoming messages will pop up right here.',
                              '桌面角标通知运行正常！新消息将会在这里弹出。'
                            ),
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {pick('Thử thông báo', 'Test alert', '测试通知')}
                      </button>
                    )}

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
                                'Đã bật thông báo nổi ở góc màn hình khi xem tab khác.',
                                'Screen corner notifications are now enabled.',
                                '桌面右下角通知已开启。'
                              ),
                            });
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {pick('Cấp quyền ngay', 'Allow notifications', '立即授权')}
                      </button>
                    )}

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
                        className="w-11 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer shrink-0 bg-slate-800 border border-slate-700"
                        style={{ backgroundColor: desktopNotifEnabled ? '#10b981' : undefined }}
                      >
                        <span
                          className={`w-[18px] h-[18px] rounded-full bg-white shadow transition-transform ${
                            desktopNotifEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Liên kết Số điện thoại & Email đồng bộ bảo mật */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Số điện thoại */}
                <form onSubmit={handleLinkPhoneSubmit} className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{pick('Số điện thoại liên kết', 'Linked Phone Number', '绑定手机号')}</span>
                    </h3>
                    {currentLinkedPhone && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                        {pick('Đã lưu', 'Saved', '已绑定')}
                      </span>
                    )}
                  </div>
                  {phoneLinkError && <div className="p-2 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px]">{phoneLinkError}</div>}
                  {phoneLinkSuccess && <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px]">{phoneLinkSuccess}</div>}
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="09xx xxx xxx / +84..."
                      className="flex-1 min-w-0 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white font-mono"
                    />
                    <button
                      type="submit"
                      disabled={isLinkingPhone}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/30 text-emerald-300 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isLinkingPhone ? '...' : pick('Lưu SĐT', 'Save', '保存')}
                    </button>
                  </div>
                </form>

                {/* Email / Google */}
                <form onSubmit={handleLinkEmailSubmit} className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-sky-400" />
                      <span>{pick('Email / Gmail liên kết', 'Linked Email / Gmail', '绑定邮箱 / Gmail')}</span>
                    </h3>
                    {isLinkedEmail && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono">
                        {pick('Đã liên kết', 'Linked', '已绑定')}
                      </span>
                    )}
                  </div>
                  {linkEmailError && <div className="p-2 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px]">{linkEmailError}</div>}
                  {linkEmailSuccess && <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px]">{linkEmailSuccess}</div>}
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={linkEmailInput}
                      onChange={(e) => setLinkEmailInput(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="flex-1 min-w-0 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white font-mono"
                    />
                    <button
                      type="submit"
                      disabled={isLinkingEmailDirect}
                      className="px-3 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/30 text-sky-300 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isLinkingEmailDirect ? '...' : pick('Lưu Email', 'Save', '保存')}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleLinkGoogleSubmit}
                    disabled={isLinkingEmailDirect}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    {pick('Đồng bộ trực tiếp với tài khoản Google', 'Sync directly with Google account', '直接同步 Google 账号')}
                  </button>
                </form>
              </div>

              {/* Đổi mật khẩu */}
              {!isGoogleUser && (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-bold text-white">{pick('Đổi Mật Khẩu', 'Change Password', '修改密码')}</h3>
                  {passwordError && <div className="p-2 rounded bg-rose-500/10 text-rose-300 text-xs">{passwordError}</div>}
                  {passwordSuccess && <div className="p-2 rounded bg-emerald-500/10 text-emerald-300 text-xs">{passwordSuccess}</div>}
                  
                  <form onSubmit={handleChangePasswordSubmit} className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder={pick('Mật khẩu cũ', 'Current password', '当前密码')} className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white" />
                      <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={pick('Mật khẩu mới', 'New password', '新密码')} className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white" />
                      <input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder={pick('Nhập lại mới', 'Confirm new', '确认新密码')} className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white" />
                    </div>
                    <div className="flex justify-end pt-1">
                      <button type="submit" disabled={isUpdatingPassword} className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold">
                        {pick('Đổi mật khẩu', 'Update password', '更新密码')}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Phiên đăng nhập */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-white">{pick('Thiết bị đang đăng nhập ({n})', 'Signed-in Devices ({n})', '已登录设备 ({n})').replace('{n}', String(sessions.length))}</h3>
                  <button type="button" onClick={fetchSessions} className="p-1 rounded bg-slate-900 text-slate-400 hover:text-white">
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {sessions.map((sess) => (
                    <div key={sess.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {renderDeviceIconByType(sess.deviceType || 'laptop', 'w-4 h-4')}
                        <div>
                          <div className="text-xs font-bold text-white">{sess.deviceName}</div>
                          <div className="text-[10px] text-slate-400">{sess.location || pick('Việt Nam', 'Unknown Location', '未知位置')} • {formatSessionTime(sess.loginAt)}</div>
                        </div>
                      </div>
                      {sess.isCurrent ? (
                        <span className="text-[10px] text-emerald-400 font-bold">{pick('Máy này', 'This device', '本机')}</span>
                      ) : (
                        <button type="button" onClick={() => handleLogoutSession(sess.id)} className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 text-[10px]">
                          {t('nav.logout')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Đăng xuất */}
              <div className="bg-slate-950/60 border border-rose-500/20 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white">{pick('Đăng xuất tài khoản', 'Log Out Account', '退出账号登录')}</div>
                  <div className="text-[10px] text-slate-400">{pick('Kết thúc phiên làm việc hiện tại trên thiết bị này', 'End the current session on this device', '结束此设备上的当前登录会话')}</div>
                </div>
                <button type="button" onClick={handleDirectLogout} className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5">
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('nav.logout')}</span>
                </button>
              </div>

            </div>
          )}

          {/* TAB 4: 100 THÀNH TỰU CLSEND */}
          {activeTab === 'achievements' && (
            <AchievementsShowcase />
          )}

          {/* TAB 5 (ẨN): CHẾ ĐỘ NHÀ PHÁT TRIỂN CỤC BỘ */}
          {activeTab === 'developer' && canAccessDevTab && (
            <DeveloperModePanel
              isDev={isDev}
              onAfterLock={() => setActiveTab('account')}
            />
          )}

        </main>

      </div>

      <BadgePickerModal
        isOpen={isBadgeModalOpen}
        onClose={() => {
          setIsBadgeModalOpen(false);
          syncSettingsRoute(activeTab, false);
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
          setSavedSuccess(true);
          setTimeout(() => setSavedSuccess(false), 1800);
        }}
      />
    </div>
  );
};
