/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth, getClientDeviceId } from './context/AuthContext';
import { AchievementProvider } from './context/AchievementContext';
import { AchievementToastContainer } from './components/AchievementToastContainer';
import { clsendWebRtcClient } from './utils/webrtcP2P';
import { LanguageProvider, useLanguage, pickLang, normalizeLanguageCode } from './context/LanguageContext';
import { AuthModal } from './components/auth/AuthModal';
import { Navbar } from './components/Navbar';
import { SendView } from './components/SendView';

// High-Performance Lazy-Loaded Secondary Views, Modals & Secondary Pages
const ReceiveView = React.lazy(() => import('./components/ReceiveView').then(m => ({ default: m.ReceiveView })));
const ChatRoomView = React.lazy(() => import('./components/ChatRoomView').then(m => ({ default: m.ChatRoomView })));
const CloudDriveView = React.lazy(() => import('./components/CloudDriveView').then(m => ({ default: m.CloudDriveView })));
const SettingsModal = React.lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));
const DevCloudConsoleModal = React.lazy(() => import('./components/DevCloudConsoleModal').then(m => ({ default: m.DevCloudConsoleModal })));
const DevDatastorePage = React.lazy(() => import('./components/DevDatastorePage').then(m => ({ default: m.DevDatastorePage })));
const RulesModal = React.lazy(() => import('./components/RulesModal').then(m => ({ default: m.RulesModal })));
const TermsOfServicePage = React.lazy(() => import('./components/TermsOfServicePage').then(m => ({ default: m.TermsOfServicePage })));
const AchievementsPage = React.lazy(() => import('./components/AchievementsPage').then(m => ({ default: m.AchievementsPage })));
const GoogleDisplayNameModal = React.lazy(() => import('./components/auth/GoogleDisplayNameModal').then(m => ({ default: m.GoogleDisplayNameModal })));
const RobloxModerationModal = React.lazy(() => import('./components/RobloxModerationModal').then(m => ({ default: m.RobloxModerationModal })));
const ErrorChatAssistantModal = React.lazy(() => import('./components/ErrorChatAssistantModal').then(m => ({ default: m.ErrorChatAssistantModal })));
const DataStorageAvatarsModal = React.lazy(() => import('./components/DataStorageAvatars').then(m => ({ default: m.DataStorageAvatarsModal })));
const DesktopInstallModal = React.lazy(() => import('./components/DesktopInstallModal').then(m => ({ default: m.DesktopInstallModal })));
const DesktopSyncModal = React.lazy(() => import('./components/DesktopSyncModal').then(m => ({ default: m.DesktopSyncModal })));
const LandingPage = React.lazy(() => import('./components/LandingPage').then(m => ({ default: m.LandingPage })));
const VideoPlayerPage = React.lazy(() => import('./components/VideoPlayerPage').then(m => ({ default: m.VideoPlayerPage })));
import { registerErrorChatListener, registerDownloadToast, ErrorChatInfo } from './utils/fileDownload';
import { registerToastListener, showGlobalToast } from './utils/toast';
import { SilkFabricBackground } from './components/SilkFabricBackground';
import { sendDesktopMessageNotification, sendDesktopFileNotification, isDesktopOrStandaloneApp } from './utils/desktopNotification';
import { cleanAllPwaCachesAndBloat } from './utils/pwaStorageCleaner';
import { MobileLayout } from './components/mobile/MobileLayout';
import { PerfDebugWidget } from './components/PerfDebugWidget';
import { db, auth } from './firebase/config';
import { collection, query, where, onSnapshot, orderBy, limit, doc, updateDoc, setDoc } from 'firebase/firestore';
import { 
  Send, 
  Loader2, 
  ShieldAlert, 
  Database, 
  MessageSquare, 
  MessageSquareText, 
  X, 
  Download, 
  Check, 
  Copy, 
  CheckCheck 
} from 'lucide-react';
import { isDevUser } from './utils/devModeration';
import { playReceiveSound } from './utils/sound';
import { formatFileSize, isSmartTv } from './utils/device';
import { autoCalibrateAndApplyDpi } from './utils/dpi';
import { renderClickableText } from './utils/textFormat';
import { setTabNotificationBadge, registerUnreadCountListener } from './utils/tabNotification';
import { notifyScrolling } from './utils/scrollPerformance';
import { unwrapSecureBase64Message } from './utils/base64Security';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  getAnnouncementRoomTitle,
  requestSingleAnnouncementTranslation,
} from './utils/announcements';
import { readChatUserPreferences } from './utils/chatPreferences';
import { subscribeUserFriendships } from './utils/friends';
import { getPageSegments, pushPageRoute, replacePageRoute } from './utils/urlRoute';
import { AchievementCategory, CATEGORY_ORDER_100 } from './data/achievements100';

function parseAchievementCategorySegment(seg?: string): 'all' | AchievementCategory {
  if (seg && CATEGORY_ORDER_100.includes(seg as AchievementCategory)) {
    return seg as AchievementCategory;
  }
  return 'all';
}

function MainApp() {
  const { currentUser, loading, settings, verifyEmailCodeAndLink, userProfile } = useAuth();
  const { currentLang, messageLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'settings';
  });
  const [settingsInitialTab, setSettingsInitialTab] = useState<string | undefined>(() => {
    const segs = getPageSegments();
    return segs[1] === 'settings' ? segs[2] || undefined : undefined;
  });
  const [settingsBadgeOpen, setSettingsBadgeOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'settings' && segs[3] === 'badges';
  });
  const [isDevConsoleOpen, setIsDevConsoleOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'dev-console';
  });
  const [devConsoleInitialTab, setDevConsoleInitialTab] = useState<string | undefined>(() => {
    const segs = getPageSegments();
    return segs[1] === 'dev-console' ? segs[2] || undefined : undefined;
  });
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isMandatoryRules, setIsMandatoryRules] = useState(false);
  const [isGoogleDisplayNameOpen, setIsGoogleDisplayNameOpen] = useState(false);
  const [incomingCount, setIncomingCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [chatNotification, setChatNotification] = useState<{ id: string; senderName: string; text: string } | null>(null);
  const [copiedNoticeText, setCopiedNoticeText] = useState(false);
  const [errorChatInfo, setErrorChatInfo] = useState<ErrorChatInfo | null>(null);
  const [showDataChannelAvatars, setShowDataChannelAvatars] = useState(false);
  const [isStorageAvatarsModalOpen, setIsStorageAvatarsModalOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'storage-avatars';
  });
  const [isDesktopModalOpen, setIsDesktopModalOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'install';
  });
  const [installModalTab, setInstallModalTab] = useState<'mobile' | 'pc'>(() => {
    const segs = getPageSegments();
    return segs[1] === 'install' && segs[2] === 'pc' ? 'pc' : 'mobile';
  });
  const [isDesktopSyncOpen, setIsDesktopSyncOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'sync';
  });
  const [urlSyncCode, setUrlSyncCode] = useState<string>('');
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  // Auto-detect ?syncCode=123456 in URL (e.g. from mobile camera or QR code)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('syncCode') || params.get('sync');
      if (code && code.replace(/[^0-9]/g, '').length === 6) {
        setUrlSyncCode(code.replace(/[^0-9]/g, ''));
        setIsDesktopSyncOpen(true);
      }
    }
  }, []);

  // Automatic one-time cleanup of legacy 500MB bloated P2P caches and unused blobs
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const cleanedKey = 'cloudsend_pwa_500mb_bloat_cleared_v2';
      if (!localStorage.getItem(cleanedKey)) {
        cleanAllPwaCachesAndBloat()
          .then((res) => {
            localStorage.setItem(cleanedKey, 'true');
            if (res.freedMb > 0) {
              console.log(`[PWA Optimizer] Successfully freed ${res.freedMb} MB of legacy cache!`);
            }
          })
          .catch(() => {});
      }
    }
  }, []);
  // Dedicated Landing Page Tab (Reflected in URL ?page=landing or ?tab=landing or #landing) - skipped on installed desktop/PWA apps
  const [isLandingTab, setIsLandingTab] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      if (isDesktopOrStandaloneApp()) return false;
      const params = new URLSearchParams(window.location.search);
      const seg0 = getPageSegments()[0] || '';
      const tab = params.get('tab');
      return seg0 === 'landing' || seg0 === 'intro' || tab === 'landing' || window.location.hash === '#landing';
    }
    return false;
  });

  // Dedicated Official Rules & Terms of Service Page (?page=rules or ?page=terms)
  const [isRulesPage, setIsRulesPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const seg0 = getPageSegments()[0] || '';
      const tab = params.get('tab');
      return seg0 === 'rules' || seg0 === 'terms' || seg0 === 'privacy' || seg0 === 'chinh-sach-bao-mat' || seg0 === 'dieu-khoan' || tab === 'rules' || tab === 'terms' || tab === 'privacy' || window.location.pathname === '/privacy' || window.location.hash === '#rules' || window.location.hash === '#terms' || window.location.hash === '#privacy';
    }
    return false;
  });

  // Dedicated 100 Achievements Page (?page=achievements or ?page=achievements/<category>)
  const [isAchievementsPage, setIsAchievementsPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      return seg0 === 'achievements';
    }
    return false;
  });
  const [achievementsCategory, setAchievementsCategory] = useState<'all' | AchievementCategory>(() => {
    if (typeof window !== 'undefined') {
      const segs = getPageSegments();
      if (segs[0] === 'achievements') {
        return parseAchievementCategorySegment(segs[1]);
      }
    }
    return 'all';
  });

  // Dedicated Video Player Page (?page=player or ?page=watch or ?tab=player or #player or #watch or pathname /watch)
  const [isPlayerPage, setIsPlayerPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const seg0 = getPageSegments()[0] || '';
      const tab = params.get('tab');
      const pathname = window.location.pathname;
      return seg0 === 'player' || seg0 === 'watch' || tab === 'player' || tab === 'watch' || 
             pathname === '/player' || pathname.startsWith('/watch') || 
             window.location.hash === '#player' || window.location.hash === '#watch';
    }
    return false;
  });

  // Track whether an unauthenticated visitor has clicked to open the AuthModal
  const [showAuthModal, setShowAuthModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      return seg0 === 'login' || seg0 === 'auth' || seg0 === 'register';
    }
    return false;
  });

  // Ensure unauthenticated web visitors see ?page=landing, while desktop/standalone apps skip directly to app/auth
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      if (isDesktopOrStandaloneApp()) {
        if (seg0 === 'landing' || seg0 === 'intro') {
          setIsLandingTab(false);
          replacePageRoute([currentUser ? 'send' : 'login']);
        }
        return;
      }
      if (
        !currentUser && 
        !showAuthModal && 
        !isRulesPage && 
        !isPlayerPage &&
        !isAchievementsPage &&
        seg0 !== 'login' && 
        seg0 !== 'auth' && 
        seg0 !== 'datastore' &&
        seg0 !== 'rules' &&
        seg0 !== 'terms' &&
        seg0 !== 'privacy' &&
        seg0 !== 'chinh-sach-bao-mat' &&
        seg0 !== 'dieu-khoan' &&
        seg0 !== 'player' &&
        seg0 !== 'watch' &&
        seg0 !== 'achievements'
      ) {
        if (seg0 !== 'landing') {
          replacePageRoute(['landing']);
          setIsLandingTab(true);
        }
      }
    }
  }, [currentUser, showAuthModal, isRulesPage, isPlayerPage, isAchievementsPage]);

  const [activeTab, setActiveTab] = useState<'send' | 'receive' | 'chat' | 'drive'>(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      if (seg0 === 'receive') return 'receive';
      if (seg0 === 'chat') return 'chat';
      if (seg0 === 'drive' || seg0 === 'storage') return 'drive';
    }
    return 'send';
  });

  const [visitedTabs, setVisitedTabs] = useState<Set<'send' | 'receive' | 'chat' | 'drive'>>(() => new Set([activeTab]));

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  // Capture PWA beforeinstallprompt event for 1-click desktop installation
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  // Shortcut: Ctrl + Shift + A + S to reveal data channel avatars and open modal
  useEffect(() => {
    let pendingA = false;
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === 'a') {
          pendingA = true;
          lastKeyTime = Date.now();
        } else if (key === 's' && (pendingA || Date.now() - lastKeyTime < 2500)) {
          e.preventDefault();
          setShowDataChannelAvatars(true);
          setIsStorageAvatarsModalOpen(true);
          pushPageRoute([activeTabRef.current, 'storage-avatars']);
          pendingA = false;
        } else if (key === 's' && !pendingA) {
          e.preventDefault();
          setShowDataChannelAvatars(true);
          setIsStorageAvatarsModalOpen(true);
          pushPageRoute([activeTabRef.current, 'storage-avatars']);
        }
      } else {
        pendingA = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const unregister = registerErrorChatListener((info) => {
      setErrorChatInfo(info);
    });
    return () => unregister();
  }, []);

  const [activeToast, setActiveToast] = useState<{ id: string; text: string; type: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    const unregister = registerToastListener((text, type = 'success') => {
      const id = Date.now().toString();
      setActiveToast({ id, text, type });
      setTimeout(() => {
        setActiveToast(prev => prev?.id === id ? null : prev);
      }, type === 'error' ? 4800 : 3200);
    });
    const unregisterDownload = registerDownloadToast((msg) => {
      showGlobalToast(msg.text, msg.type);
    });
    return () => {
      unregister();
      unregisterDownload();
    };
  }, []);

  // Real-time Automatic Mobile DPI & Viewport Detection
  const checkIsMobileDPI = (): boolean => {
    if (typeof window === 'undefined') return false;

    // Smart TVs (LG WebOS, Samsung Tizen, Android TV, Apple TV, Sony, etc.) always use the widescreen layout
    if (isSmartTv()) {
      return false;
    }

    const width = window.innerWidth;
    const ua = navigator.userAgent || '';
    const isTv = /(smart-tv|smarttv|googletv|appletv|android tv|hbbtv|pov_tv|netcast|webos|web0s|tizen|viera|bravia|sonydtv|roku|firetv|hisense|tcl|crkey|chromecast|\btv\b|lgbrowser|lg browser)/i.test(ua);
    if (isTv) {
      return false;
    }

    const isMobileUA = /mobile|iphone|ipod|blackberry|opera mini|iemobile|wpdesktop|android.*mobile/i.test(ua);
    const isIPad = /ipad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    // Large desktop / laptop screen (>= 1024px) without mobile UA is Desktop
    if (width >= 1024 && !isMobileUA) {
      return false;
    }

    // Standard phone viewport / mobile preview in DevTools or AI Studio (<= 840px)
    if (width <= 840) {
      return true;
    }

    // Physical screen dimensions for phones
    const isMobileScreenWidth = typeof window.screen !== 'undefined' && window.screen.width > 0 && window.screen.width <= 840;

    // Coarse touch input with compact width
    const isCoarseTouch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const isTouchMobileViewport = isCoarseTouch && (width <= 900 || (typeof window.screen !== 'undefined' && window.screen.width <= 900));

    // High DPI mobile phone display
    const isHighDPIPhone = (window.devicePixelRatio || 1) >= 1.5 && (width <= 900 && (isMobileUA || isCoarseTouch));

    return isMobileScreenWidth || isMobileUA || isTouchMobileViewport || isHighDPIPhone;
  };

  const [isMobileScreen, setIsMobileScreen] = useState<boolean>(() => checkIsMobileDPI());
  const [manualViewOverride, setManualViewOverride] = useState<'mobile' | 'desktop' | null>(null);

  // Clear any old stuck localStorage preference from previous turns so user is never locked out of mobile view
  useEffect(() => {
    try {
      localStorage.removeItem('cloudsend_view_mode_pref');
    } catch {
      // ignore
    }
  }, []);

  // Listen for real-time window resize, orientation change, and media queries
  useEffect(() => {
    const handleResize = () => {
      const isMobile = checkIsMobileDPI();
      setIsMobileScreen(isMobile);
      // When screen size changes (e.g. user toggles device toolbar between PC and Phone in browser or AI Studio),
      // clear any manual override so the view follows the new device mode immediately
      setManualViewOverride(null);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    const mqlWidth = window.matchMedia ? window.matchMedia('(max-width: 840px)') : null;
    const mqlPointer = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;

    if (mqlWidth?.addEventListener) {
      mqlWidth.addEventListener('change', handleResize);
    }
    if (mqlPointer?.addEventListener) {
      mqlPointer.addEventListener('change', handleResize);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      if (mqlWidth?.removeEventListener) {
        mqlWidth.removeEventListener('change', handleResize);
      }
      if (mqlPointer?.removeEventListener) {
        mqlPointer.removeEventListener('change', handleResize);
      }
    };
  }, []);

  // Active view mode: follows manual override if user explicitly clicked toggle during this screen size,
  // otherwise 100% automatically follows device DPI / viewport width
  const isMobileMode = manualViewOverride !== null ? (manualViewOverride === 'mobile') : isMobileScreen;

  const handleToggleViewMode = React.useCallback(() => {
    // If currently mobile, switch to desktop; if desktop, switch to mobile
    setManualViewOverride((prev) => {
      const currentMobile = prev !== null ? prev === 'mobile' : isMobileScreen;
      return currentMobile ? 'desktop' : 'mobile';
    });
  }, [isMobileScreen]);

  const notifiedTransfersRef = useRef<Set<string>>(new Set());
  const initialTransfersLoadedRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const [incomingTransferNotice, setIncomingTransferNotice] = useState<{
    id: string;
    senderName: string;
    senderDevice: string;
    fileName?: string;
    fileSize?: number;
    textContent?: string;
  } | null>(null);

  // Keep tab notification badge (Facebook green dot favicon + Discord (N) title) synchronized with unreadMessagesCount
  useEffect(() => {
    setTabNotificationBadge(unreadMessagesCount);
  }, [unreadMessagesCount]);

  // Register unread listener so chat subcomponents or manual tests can trigger badges
  useEffect(() => {
    const unregister = registerUnreadCountListener((updater) => {
      setUnreadMessagesCount(updater);
    });
    return () => unregister();
  }, []);

  // When window gains focus or document becomes visible, clear unread count if user is already on Chat tab
  useEffect(() => {
    const handleClearIfFocusedChat = () => {
      if (activeTabRef.current === 'chat' && !document.hidden) {
        setUnreadMessagesCount(0);
        setChatNotification(null);
      }
    };

    document.addEventListener('visibilitychange', handleClearIfFocusedChat);
    window.addEventListener('focus', handleClearIfFocusedChat);
    return () => {
      document.removeEventListener('visibilitychange', handleClearIfFocusedChat);
      window.removeEventListener('focus', handleClearIfFocusedChat);
    };
  }, []);

  // Global Real-time Unread Message Tracking for ClSend <Announcements>
  useEffect(() => {
    if (!currentUser) return;
    const sessionStartTime = Date.now();
    const messagesRef = collection(db, 'rooms', PUBLIC_ANNOUNCEMENT_ROOM_ID, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'desc'), limit(1));

    let isInitialSnapshot = true;
    let initialDocId: string | null = null;
    let activeCancelled = false;
    const unsubscribe = onSnapshot(q, (snapshot) => {
      // Bỏ qua snapshot đầu tiên chứa tin nhắn cũ khi app vừa khởi động hoặc cập nhật
      if (isInitialSnapshot) {
        isInitialSnapshot = false;
        if (!snapshot.empty) {
          initialDocId = snapshot.docs[0].id;
        }
        return;
      }

      snapshot.docChanges().forEach(async (change) => {
        if (change.type === 'added') {
          if (initialDocId && change.doc.id === initialDocId) {
            return;
          }
          const msg = change.doc.data();
          const msgTime = (msg.serverTimestamp?.toMillis?.()) || 
                          (msg.serverTimestamp?.seconds ? msg.serverTimestamp.seconds * 1000 : 0) ||
                          msg.timestamp || 
                          (msg.createdAt ? new Date(msg.createdAt).getTime() : 0);
          if (msgTime > (sessionStartTime + 2000) && msg.senderId !== currentUser.uid && msg.senderDevice !== settings?.deviceName) {
            const isViewingChat = activeTabRef.current === 'chat' && !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
            if (!isViewingChat) {
              setUnreadMessagesCount((prev) => prev + 1);
              if (settings?.soundEnabled) {
                playReceiveSound();
              }

              const annTransPref = readChatUserPreferences(currentUser.uid).roomTranslationByRoom?.[PUBLIC_ANNOUNCEMENT_ROOM_ID];
              const isAnnTranslateOn = Boolean(annTransPref?.enabled);
              const targetLang = normalizeLanguageCode(annTransPref?.targetLang || messageLang || currentLang);
              const rawText = msg.text ? unwrapSecureBase64Message(msg.text) : '';
              let translatedPreview = isAnnTranslateOn ? (msg.translations?.[targetLang] || rawText) : rawText;

              if (isAnnTranslateOn && rawText && !msg.translations?.[targetLang]) {
                try {
                  const fastTranslated = await Promise.race<string | null>([
                    requestSingleAnnouncementTranslation(rawText, targetLang),
                    new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
                  ]);
                  if (fastTranslated) {
                    translatedPreview = fastTranslated;
                  }
                } catch {}
              }

              if (activeCancelled) return;

              const previewText = translatedPreview || (msg.attachments?.length ? pick('Đã gửi {count} tệp đính kèm', 'Sent {count} attachment(s)', '发送了 {count} 个附件').replace('{count}', String(msg.attachments.length)) : pick('Thông báo cập nhật mới từ ClSend', 'New ClSend update announcement', 'ClSend 新更新公告'));
              const roomTitle = getAnnouncementRoomTitle(targetLang);
              const senderLabel = msg.senderName ? `${roomTitle} • ${msg.senderName}` : roomTitle;

              setChatNotification({
                id: change.doc.id,
                senderName: senderLabel,
                text: previewText
              });
              // Send native desktop notification (supported on both Windows Electron & Web PWA)
              sendDesktopMessageNotification({
                senderName: senderLabel,
                text: previewText,
                onClick: () => {
                  handleTabChange('chat');
                  setChatNotification(null);
                }
              });
            }
          }
        }
      });
    }, (err) => {
      console.warn('Announcement channel listener notice:', err);
    });

    return () => {
      activeCancelled = true;
      unsubscribe();
    };
  }, [currentUser, settings?.soundEnabled, currentLang]);

  // Global Background Listener for Direct Messages & Joined Rooms (triggers OS corner notifications even when on another tab or non-Chat tab)
  useEffect(() => {
    if (!currentUser?.uid) return;
    const sessionStartTime = Date.now();
    const roomUnsubMap = new Map<string, () => void>();
    const initialRoomMsgIds = new Map<string, string | null>();
    let acceptedFriendUids = new Set<string>();
    let cancelled = false;

    const unsubFriends = subscribeUserFriendships(db, currentUser.uid, (fState) => {
      acceptedFriendUids = fState.acceptedFriendUids;
    });

    const clearAllRoomWatchers = () => {
      roomUnsubMap.forEach((unsub) => {
        try {
          unsub();
        } catch {}
      });
      roomUnsubMap.clear();
    };

    const roomsQuery = query(collection(db, 'rooms'), limit(50));
    const unsubscribeRooms = onSnapshot(
      roomsQuery,
      (roomsSnap) => {
        if (cancelled) return;
        const prefs = readChatUserPreferences(currentUser.uid);
        const mutedSet = new Set(prefs.mutedRoomIds || []);

        const accessibleRooms: Array<{
          id: string;
          name?: string;
          isDirect?: boolean;
          blockExternalShare?: boolean;
          members?: any[];
          updatedAt?: any;
          lastMessageAt?: any;
        }> = [];

        roomsSnap.forEach((docSnap) => {
          const id = docSnap.id;
          if (id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return;
          if (mutedSet.has(id)) return;
          const data = docSnap.data() as any;

          const isDmParticipant =
            Boolean(data.isDirect) &&
            (Array.isArray(data.dmParticipantIds)
              ? data.dmParticipantIds.includes(currentUser.uid)
              : Array.isArray(data.members) && data.members.some((m: any) => m.uid === currentUser.uid));

          const isJoinedGroup =
            !data.isDirect &&
            (id === 'public-relay-lounge' ||
              data.ownerId === currentUser.uid ||
              data.createdBy === currentUser.uid ||
              (Array.isArray(data.members) && data.members.some((m: any) => m.uid === currentUser.uid)));

          if (isDmParticipant || isJoinedGroup) {
            accessibleRooms.push({ id, ...data });
          }
        });

        // Prioritize DMs & recently active rooms, cap at 12 listeners for optimal quota/perf
        accessibleRooms.sort((a, b) => {
          if (Boolean(a.isDirect) !== Boolean(b.isDirect)) return a.isDirect ? -1 : 1;
          const tA = new Date(a.lastMessageAt || a.updatedAt || 0).getTime() || 0;
          const tB = new Date(b.lastMessageAt || b.updatedAt || 0).getTime() || 0;
          return tB - tA;
        });

        const watchedRooms = accessibleRooms.slice(0, 12);
        const targetIds = new Set(watchedRooms.map((r) => r.id));

        // Remove stale listeners
        for (const [rid, unsub] of roomUnsubMap.entries()) {
          if (!targetIds.has(rid)) {
            try {
              unsub();
            } catch {}
            roomUnsubMap.delete(rid);
            initialRoomMsgIds.delete(rid);
          }
        }

        // Attach listeners to newly discovered rooms
        watchedRooms.forEach((room) => {
          if (roomUnsubMap.has(room.id)) return;
          const msgQ = query(
            collection(db, 'rooms', room.id, 'messages'),
            orderBy('createdAt', 'desc'),
            limit(1)
          );

          let firstSnap = true;
          const unsubMsg = onSnapshot(
            msgQ,
            (msgSnap) => {
              if (cancelled) return;
              if (firstSnap) {
                firstSnap = false;
                initialRoomMsgIds.set(room.id, msgSnap.empty ? null : msgSnap.docs[0].id);
                return;
              }

              msgSnap.docChanges().forEach((change) => {
                if (change.type !== 'added') return;
                const prevInitialId = initialRoomMsgIds.get(room.id);
                if (prevInitialId && change.doc.id === prevInitialId) return;

                const msg = change.doc.data() as any;
                const msgTime =
                  msg.serverTimestamp?.toMillis?.() ||
                  (msg.serverTimestamp?.seconds ? msg.serverTimestamp.seconds * 1000 : 0) ||
                  msg.timestamp ||
                  (msg.createdAt ? new Date(msg.createdAt).getTime() : 0);

                if (msgTime <= sessionStartTime + 1500) return;
                if (msg.senderId === currentUser.uid) return;
                if (msg.senderDevice && settings?.deviceName && msg.senderDevice === settings.deviceName) return;

                const currentPrefs = readChatUserPreferences(currentUser.uid);
                if (currentPrefs.mutedRoomIds?.includes(room.id)) return;

                // Non-friend DMs go silently to "Chờ" without floating notification bubbles or lag
                if (room.isDirect) {
                  const dmPeerUid =
                    (Array.isArray((room as any).dmParticipantIds)
                      ? (room as any).dmParticipantIds.find((id: string) => id && id !== currentUser.uid)
                      : '') ||
                    (Array.isArray(room.members)
                      ? room.members.find((m: any) => m.uid && m.uid !== currentUser.uid)?.uid
                      : '') ||
                    msg.senderId ||
                    '';
                  if (!dmPeerUid || !acceptedFriendUids.has(dmPeerUid)) {
                    return;
                  }
                }

                const isWindowFocused =
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
                const isViewingChat = activeTabRef.current === 'chat' && isWindowFocused;

                // Always update unread badge & in-app toast if user is on another main tab (Send/Receive/Drive)
                if (!isViewingChat) {
                  setUnreadMessagesCount((prev) => prev + 1);
                  if (activeTabRef.current !== 'chat' && settings?.soundEnabled) {
                    playReceiveSound();
                  }

                  const rawText = msg.text ? unwrapSecureBase64Message(msg.text) : '';
                  const previewText = room.blockExternalShare
                    ? pick('Đã gửi một tin nhắn mới', 'Sent a new message', '发送了一条新消息')
                    : rawText ||
                      (msg.attachments?.length
                        ? pick('Đã gửi {count} tệp đính kèm', 'Sent {count} attachment(s)', '发送了 {count} 个附件').replace('{count}', String(msg.attachments.length))
                        : pick('Đã gửi một tin nhắn mới', 'Sent a new message', '发送了一条新消息'));

                  const senderName =
                    msg.senderName ||
                    (Array.isArray(room.members)
                      ? room.members.find((m: any) => m.uid === msg.senderId)?.displayName
                      : undefined) ||
                    pick('Người dùng', 'User', '用户');

                  const headerLabel =
                    !room.isDirect && room.name ? `${senderName} • ${room.name}` : senderName;

                  if (activeTabRef.current !== 'chat') {
                    setChatNotification({
                      id: change.doc.id,
                      senderName: headerLabel,
                      text: previewText,
                    });
                  }

                  if (!isWindowFocused) {
                    sendDesktopMessageNotification({
                      senderName,
                      text: previewText,
                      roomName: room.isDirect ? undefined : room.name,
                      roomId: room.id,
                      messageId: change.doc.id,
                      isDirect: Boolean(room.isDirect),
                      onClick: () => {
                        handleTabChange('chat');
                        setChatNotification(null);
                      },
                    });
                  }
                }
              });
            },
            () => {
              // ignore per-room background listener transient notices
            }
          );

          roomUnsubMap.set(room.id, unsubMsg);
        });
      },
      (err) => {
        console.warn('Background rooms notification listener notice:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubFriends();
      unsubscribeRooms();
      clearAllRoomWatchers();
    };
  }, [currentUser?.uid, settings?.soundEnabled, settings?.deviceName, currentLang]);

  // When user switches to chat, clear unread count and notification banner
  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadMessagesCount(0);
      setChatNotification(null);
    }
  }, [activeTab]);

  // Auto-verify when user clicks the link from their Gmail inbox
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('emailVerifyCode');
    const email = params.get('email');
    if (code && email && currentUser && verifyEmailCodeAndLink) {
      verifyEmailCodeAndLink(email, code)
        .then(() => {
          window.history.replaceState(null, '', window.location.pathname);
        })
        .catch((err) => {
          console.warn('Auto verify email link error:', err);
        });
    }
  }, [currentUser, verifyEmailCodeAndLink]);

  // Check if first-time login / register needs to accept community rules & configure display name
  useEffect(() => {
    if (!currentUser) return;

    // Track user login count in localStorage and check if returning user
    const userLoginCountKey = `cloudsend_login_count_${currentUser.uid}`;
    const prevCount = parseInt(localStorage.getItem(userLoginCountKey) || '0', 10);
    const newCount = prevCount + 1;
    localStorage.setItem(userLoginCountKey, String(newCount));

    // Priority for users logging in more than once ("nếu người dùng đăng nhập trên 1 lần thì sẽ ko cần hiện cái bảng chấp nhận điều khoản và đặt tên nếu đã đặt tên hoặc ko thích đặt")
    const isReturningUser = newCount > 1 || prevCount >= 1;

    // 1. Mandatory rules modal:
    const userAccepted = localStorage.getItem(`cloudsend_rules_accepted_${currentUser.uid}`) === 'true';
    const globalAccepted = localStorage.getItem('cloudsend_rules_accepted') === 'true';
    const profileAccepted = Boolean(userProfile?.acceptedRules);

    if (!isReturningUser && !userAccepted && !globalAccepted && !profileAccepted) {
      setIsMandatoryRules(true);
      setIsRulesOpen(true);
    } else {
      setIsMandatoryRules(false);
      setIsRulesOpen(false);
    }

    // 2. Google Display Name modal:
    const isGoogle = Boolean(
      auth.currentUser?.providerData?.some((p: any) => p.providerId === 'google.com') ||
      (currentUser.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_') && Boolean(currentUser.photoURL))
    );
    const googleNamePrompted = localStorage.getItem(`cloudsend_google_name_set_${currentUser.uid}`) === 'true' ||
      localStorage.getItem(`cloudsend_name_configured_${currentUser.uid}`) === 'true';
    const hasSetName = Boolean(userProfile?.hasSetName || (userProfile?.displayName && userProfile.displayName !== currentUser.email?.split('@')[0]));

    if (isGoogle && !googleNamePrompted && !isReturningUser && !hasSetName) {
      setIsGoogleDisplayNameOpen(true);
    } else {
      setIsGoogleDisplayNameOpen(false);
    }
  }, [currentUser?.uid, userProfile?.hasSetName, userProfile?.acceptedRules]);

  const handleAcceptRules = React.useCallback(() => {
    if (currentUser?.uid) {
      localStorage.setItem(`cloudsend_rules_accepted_${currentUser.uid}`, 'true');
      setDoc(doc(db, 'users', currentUser.uid), { acceptedRules: true }, { merge: true }).catch(() => {});
    }
    localStorage.setItem('cloudsend_rules_accepted', 'true');
    setIsRulesOpen(false);
    setIsMandatoryRules(false);
  }, [currentUser?.uid]);

  const handleOpenRulesManually = React.useCallback(() => {
    setIsMandatoryRules(false);
    pushPageRoute(['rules']);
    setIsRulesPage(true);
  }, []);

  // Keep standard crisp responsive sizing on TV and automatic high-DPI handling
  const isTv = settings?.deviceType === 'tv' || settings?.tvModeEnabled || isSmartTv();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    // Automatically calibrate DPI, high-density screen adjustments, and TV adaptations
    autoCalibrateAndApplyDpi();

    const handleDpiChange = () => {
      autoCalibrateAndApplyDpi();
    };

    window.addEventListener('resize', handleDpiChange);
    window.addEventListener('orientationchange', handleDpiChange);

    return () => {
      window.removeEventListener('resize', handleDpiChange);
      window.removeEventListener('orientationchange', handleDpiChange);
    };
  }, [isTv]);

  // TV Remote Control Keyboard Navigation (Arrow Keys / Enter / Back / Tab Switch)
  useEffect(() => {
    if (!isTv) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      
      // Remote D-Pad Tab Switching (when not typing in form field)
      if (!isInput) {
        if (e.key === 'ArrowLeft') {
          setActiveTab(prev => (prev === 'chat' ? 'receive' : prev === 'receive' ? 'send' : 'chat'));
        } else if (e.key === 'ArrowRight') {
          setActiveTab(prev => (prev === 'send' ? 'receive' : prev === 'receive' ? 'chat' : 'send'));
        }
      }

      // Close modal on Escape or Remote Back key (10009 = Tizen Return, 461 = WebOS Back)
      if (e.key === 'Escape' || e.key === 'GoBack' || e.keyCode === 10009 || e.keyCode === 461) {
        if (isSettingsOpen) setIsSettingsOpen(false);
        if (isDevConsoleOpen) setIsDevConsoleOpen(false);
        if (isRulesOpen && !isMandatoryRules) setIsRulesOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTv, isSettingsOpen, isDevConsoleOpen, isRulesOpen, isMandatoryRules]);

  const handleTabChange = React.useCallback((tab: 'send' | 'receive' | 'chat' | 'drive') => {
    setIsAchievementsPage(false);
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsDesktopModalOpen(false);
    setActiveTab(tab);
    queueMicrotask(() => {
      pushPageRoute([tab]);
    });
  }, []);

  const handleOpenSettings = React.useCallback(() => {
    setSettingsInitialTab(undefined);
    setSettingsBadgeOpen(false);
    setIsSettingsOpen(true);
    pushPageRoute([activeTabRef.current, 'settings', isMobileMode ? '' : 'account'].filter(Boolean));
  }, [isMobileMode]);

  const handleCloseSettings = React.useCallback(() => {
    setIsSettingsOpen(false);
    setSettingsBadgeOpen(false);
    pushPageRoute([activeTabRef.current]);
  }, []);

  const handleOpenDevConsole = React.useCallback(() => {
    setDevConsoleInitialTab(undefined);
    setIsDevConsoleOpen(true);
    pushPageRoute([activeTabRef.current, 'dev-console', 'users']);
  }, []);

  const handleCloseDevConsole = React.useCallback(() => {
    setIsDevConsoleOpen(false);
    pushPageRoute([activeTabRef.current]);
  }, []);

  const handleOpenAchievementsPage = React.useCallback(() => {
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsDesktopModalOpen(false);
    setIsRulesPage(false);
    setIsDatastorePage(false);
    setAchievementsCategory('all');
    setIsAchievementsPage(true);
    pushPageRoute(['achievements']);
  }, []);

  const handleOpenDevPage = React.useCallback(() => {
    pushPageRoute(['datastore']);
    setIsDatastorePage(true);
  }, []);

  // Dedicated Datastore Page Mode (Direct Datastore Web Interface)
  const [isDatastorePage, setIsDatastorePage] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const seg0 = getPageSegments()[0] || '';
    return (
      seg0 === 'datastore' ||
      seg0 === 'dev-cloud' ||
      window.location.hash === '#datastore' ||
      window.location.hash === '#dev-cloud' ||
      window.location.pathname === '/datastore' ||
      window.location.pathname === '/dev-cloud'
    );
  });

  // Keep route in sync with browser navigation (Back / Forward / Hash)
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const segs = getPageSegments();
      const seg0 = segs[0] || '';
      const seg1 = segs[1] || '';
      const seg2 = segs[2] || '';
      const seg3 = segs[3] || '';
      const tabParam = params.get('tab');
      const pathname = window.location.pathname;

      const nextIsPlayer =
        seg0 === 'player' || seg0 === 'watch' || tabParam === 'player' || tabParam === 'watch' ||
        pathname === '/player' || pathname.startsWith('/watch') ||
        window.location.hash === '#player' || window.location.hash === '#watch';
      setIsPlayerPage(nextIsPlayer);

      if (seg0 === 'rules' || seg0 === 'terms' || seg0 === 'privacy' || seg0 === 'chinh-sach-bao-mat' || seg0 === 'dieu-khoan' || window.location.pathname === '/privacy' || window.location.hash === '#rules' || window.location.hash === '#terms' || window.location.hash === '#privacy') {
        setIsRulesPage(true);
        setIsAchievementsPage(false);
        setIsLandingTab(false);
        setShowAuthModal(false);
        setIsDatastorePage(false);
      } else if (seg0 === 'achievements') {
        setIsAchievementsPage(true);
        setAchievementsCategory(parseAchievementCategorySegment(seg1));
        setIsRulesPage(false);
        setIsLandingTab(false);
        setShowAuthModal(false);
        setIsDatastorePage(false);
        setIsSettingsOpen(false);
      } else if (seg0 === 'landing' || seg0 === 'intro' || window.location.hash === '#landing') {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsLandingTab(true);
        setShowAuthModal(false);
        setIsDatastorePage(false);
      } else if (seg0 === 'login' || seg0 === 'auth' || seg0 === 'register') {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsLandingTab(false);
        setShowAuthModal(true);
        setIsDatastorePage(false);
      } else if (seg0 === 'datastore' || seg0 === 'dev-cloud') {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsLandingTab(false);
        setIsDatastorePage(true);
      } else {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsLandingTab(false);
        setIsDatastorePage(false);
        if (seg0 === 'receive') setActiveTab('receive');
        else if (seg0 === 'chat') setActiveTab('chat');
        else if (seg0 === 'drive' || seg0 === 'storage') setActiveTab('drive');
        else if (seg0 === 'send') setActiveTab('send');
      }

      if (seg1 === 'settings') {
        setIsSettingsOpen(true);
        setSettingsInitialTab(seg2 || undefined);
        setSettingsBadgeOpen(seg3 === 'badges');
      } else {
        setIsSettingsOpen(false);
        setSettingsBadgeOpen(false);
      }

      if (seg1 === 'dev-console') {
        setIsDevConsoleOpen(true);
        setDevConsoleInitialTab(seg2 || undefined);
      } else {
        setIsDevConsoleOpen(false);
      }

      if (seg1 === 'install') {
        setIsDesktopModalOpen(true);
        setInstallModalTab(seg2 === 'pc' ? 'pc' : 'mobile');
      } else {
        setIsDesktopModalOpen(false);
      }

      setIsDesktopSyncOpen(seg1 === 'sync');
      setIsStorageAvatarsModalOpen(seg1 === 'storage-avatars');
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  // Monitor pending incoming transfers for badge & instant floating alert in corner of screen
  // (Chuyên biệt bắt tin nhắn & tệp gửi trực tiếp từ tab Gửi, không phụ thuộc tab chat)
  useEffect(() => {
    if (!currentUser) return;
    const sessionStartTime = Date.now();
    const q = query(
      collection(db, 'transfers'),
      where('receiverId', '==', currentUser.uid),
      where('status', '==', 'pending')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setIncomingCount(snapshot.size);

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const docId = change.doc.id;
          const data = change.doc.data();
          const transferTime = data.createdAt ? new Date(data.createdAt).getTime() : Date.now();

          // Tránh lặp thông báo nếu đã hiển thị trong phiên này
          if (notifiedTransfersRef.current.has(docId)) return;

          // Nếu tin nhắn mới nhận hoặc tạo trong vòng 15 phút gần nhất
          const isRecent = transferTime > sessionStartTime - (15 * 60 * 1000);
          const shouldNotify = !initialTransfersLoadedRef.current || isRecent;

          if (shouldNotify && activeTabRef.current !== 'receive') {
            notifiedTransfersRef.current.add(docId);
            if (settings?.soundEnabled) {
              playReceiveSound();
            }
            setIncomingTransferNotice({
              id: docId,
              senderName: data.senderName || pick('Người dùng', 'User', '用户'),
              senderDevice: data.senderDevice || pick('Thiết bị', 'Device', '设备'),
              fileName: data.fileName,
              fileSize: data.fileSize,
              textContent: data.textContent,
            });

            // Native desktop notification for incoming transfer/message
            if (data.textContent) {
              sendDesktopMessageNotification({
                senderName: data.senderName || pick('Người dùng', 'User', '用户'),
                text: data.textContent,
                onClick: () => {
                  handleTabChange('receive');
                  setIncomingTransferNotice(null);
                }
              });
            } else if (data.fileName) {
              sendDesktopFileNotification({
                fileName: data.fileName,
                fileSize: formatFileSize(data.fileSize || 0),
                senderName: data.senderName,
                onClick: () => {
                  handleTabChange('receive');
                  setIncomingTransferNotice(null);
                }
              });
            }
          } else {
            notifiedTransfersRef.current.add(docId);
          }
        }
      });

      initialTransfersLoadedRef.current = true;
    }, (err) => {
      console.warn('Pending transfers count notice:', err);
    });
    return () => unsubscribe();
  }, [currentUser, settings?.soundEnabled]);

  // When user switches to receive tab, clear transfer notification banner
  useEffect(() => {
    if (activeTab === 'receive') {
      setIncomingTransferNotice(null);
    }
  }, [activeTab]);

  // Real-time WebRTC P2P Signaling & Zero-Cloud Direct File Reception
  useEffect(() => {
    if (!currentUser?.uid) {
      clsendWebRtcClient.disconnect();
      return;
    }
    const devId = getClientDeviceId();
    const displayName = userProfile?.displayName || currentUser.displayName || settings?.deviceName || 'CLSend User';
    const deviceName = settings?.deviceName || 'Device';
    clsendWebRtcClient.connect(currentUser.uid, devId, displayName, deviceName);

    const unsubscribeP2P = clsendWebRtcClient.onFileReceived((item) => {
      if (settings?.soundEnabled) {
        playReceiveSound();
      }
      showGlobalToast(
        pick(
          '⚡ Đã nhận trực tiếp P2P "{name}" từ {sender}!',
          '⚡ Received P2P direct "{name}" from {sender}!',
          '⚡ 已通过 P2P 直传接收来自 {sender} 的 “{name}”！'
        )
          .replace('{name}', item.fileName)
          .replace('{sender}', item.senderName),
        'success'
      );
      if (settings?.autoAccept && item.blobUrl) {
        try {
          const a = document.createElement('a');
          a.href = item.blobUrl;
          a.download = item.fileName || 'clsend-p2p-file';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } catch {}
      }
    });

    return () => {
      unsubscribeP2P();
    };
  }, [currentUser?.uid, userProfile?.displayName, settings?.deviceName, settings?.soundEnabled, settings?.autoAccept]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
          <Send className="w-6 h-6 animate-pulse -rotate-12" />
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
          <span>{pick('Đang kết nối Firebase Relay...', 'Connecting to Firebase Relay...', '正在连接 Firebase 中继...')}</span>
        </div>
      </div>
    );
  }

  // === ROUTE: TRANG WEB DATASTORE DEV CLOUD (YÊU CẦU ĐĂNG NHẬP VÀ XÁC THỰC QUYỀN DEV CHÍNH CHỦ) ===
  if (isDatastorePage) {
    // 1. Chưa đăng nhập -> Buộc phải đăng nhập trước
    if (!currentUser) {
      return <AuthModal />;
    }

    // 2. Đã đăng nhập nhưng KHÔNG PHẢI tài khoản DEV -> Chặn truy cập 403
    if (!isDevUser(currentUser.email)) {
      return (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-slate-100 selection:bg-rose-500 selection:text-white">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mb-4 shadow-lg shadow-rose-500/10">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-white mb-2">{pick('403 - Quyền Truy Cập Bị Từ Chối', '403 - Access Denied', '403 - 拒绝访问')}</h1>
          <p className="text-sm text-slate-400 max-w-md mb-2">
            {pick('Trang Quản Trị & DataStore chỉ dành riêng cho Quản trị viên và Nhà phát triển hệ thống ClSend.', 'The Admin & DataStore page is strictly reserved for ClSend Administrators and Developers.', '管理与 DataStore 页面仅限 ClSend 管理员和开发人员访问。')}
          </p>
          <p className="text-xs text-rose-300 font-mono bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/20 mb-6">
            {pick('Tài khoản hiện tại của bạn ({account}) không có quyền truy cập chức năng này.', 'Your current account ({account}) does not have permission to access this feature.', '您当前的账号 ({account}) 无权访问此功能。').replace('{account}', currentUser.email || pick('Khách', 'Guest', '访客'))}
          </p>
          <button
            type="button"
            onClick={() => {
              window.history.pushState(null, '', '/');
              setIsDatastorePage(false);
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all shadow-md active:scale-95"
          >
            {pick('Quay lại ứng dụng CloudSend', 'Back to ClSend App', '返回 ClSend 应用')}
          </button>
        </div>
      );
    }

    // 3. Là DEV chính chủ -> Cho phép vào (tương thích 100% cả Mobile, Tablet, PC & TV)
    return (
      <DevDatastorePage
        onBackToApp={() => {
          window.history.pushState(null, '', '/');
          setIsDatastorePage(false);
        }}
      />
    );
  }

  // Priority: Trang Riêng Biệt - Trình Phát Video Siêu Mượt (?page=player or ?page=watch)
  if (isPlayerPage) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#030712] flex items-center justify-center text-white text-xs">{pick('Đang tải Trình phát Video...', 'Loading Video Player...', '正在加载视频播放器...')}</div>}>
        <VideoPlayerPage
          onBack={(returnTab) => {
            setIsPlayerPage(false);
            const target = returnTab || activeTab;
            if (target === 'chat' || target === 'drive') {
              setActiveTab(target);
            }
            if (currentUser) {
              window.history.pushState(null, '', `/?page=${target}`);
            } else {
              window.history.pushState(null, '', '/?page=landing');
              setIsLandingTab(true);
            }
          }}
        />
      </React.Suspense>
    );
  }

  // Priority: Trang Riêng Biệt - Bộ Luật & Điều Khoản Sử Dụng Chính Thức (?page=rules or ?page=terms)
  if (isRulesPage) {
    return (
      <TermsOfServicePage
        onBack={() => {
          setIsRulesPage(false);
          if (currentUser) {
            pushPageRoute([activeTab]);
          } else {
            pushPageRoute(['landing']);
            setIsLandingTab(true);
          }
        }}
      />
    );
  }

  // Priority: Trang Riêng Biệt - 100 Thành Tựu ClSend (?page=achievements or ?page=achievements/<category>)
  if (isAchievementsPage) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#070b13] flex items-center justify-center text-white text-xs">{pick('Đang tải Thành tựu...', 'Loading Achievements...', '正在加载成就...')}</div>}>
        <AchievementsPage
          initialCategory={achievementsCategory}
          onCategoryChange={(cat) => {
            setAchievementsCategory(cat);
            pushPageRoute(cat === 'all' ? ['achievements'] : ['achievements', cat]);
          }}
          onBack={() => {
            setIsAchievementsPage(false);
            if (currentUser) {
              pushPageRoute([activeTab]);
            } else {
              pushPageRoute(['landing']);
              setIsLandingTab(true);
            }
          }}
        />
      </React.Suspense>
    );
  }

  const isInstalledApp = isDesktopOrStandaloneApp();

  // Priority 1: User explicitly viewing Landing Page tab on Web URL (?page=landing or ?tab=landing)
  if (isLandingTab && !isInstalledApp) {
    return (
      <>
        <LandingPage
          onEnterApp={() => {
            setIsLandingTab(false);
            if (currentUser) {
              pushPageRoute(['send']);
            } else {
              setShowAuthModal(true);
              pushPageRoute(['login']);
            }
          }}
          onOpenDownload={(tab) => {
            const targetTab = tab === 'pc' ? 'pc' : 'mobile';
            setInstallModalTab(targetTab);
            setIsDesktopModalOpen(true);
            pushPageRoute(['landing', 'install', targetTab]);
          }}
          onOpenRules={handleOpenRulesManually}
          isLoggedIn={Boolean(currentUser)}
          deferredPrompt={deferredInstallPrompt}
        />
        {isDesktopModalOpen && (
          <DesktopInstallModal
            isOpen={isDesktopModalOpen}
            onClose={() => {
              setIsDesktopModalOpen(false);
              pushPageRoute(['landing']);
            }}
            deferredPrompt={deferredInstallPrompt}
            initialTab={installModalTab}
            basePage="landing"
            onPwaInstalled={() => {
              setDeferredInstallPrompt(null);
              setIsDesktopModalOpen(false);
              pushPageRoute(['landing']);
            }}
          />
        )}
        {/* Rules / Terms of Service Modal */}
        {isRulesOpen && (
          <RulesModal
            isOpen={isRulesOpen}
            isMandatory={false}
            onAccept={handleAcceptRules}
            onClose={() => setIsRulesOpen(false)}
          />
        )}
      </>
    );
  }

  // Priority 2: If not signed in -> Prioritize Landing Page on Web, or AuthModal directly on Desktop / Nativefier / Tauri / PWA App
  if (!currentUser) {
    if (isInstalledApp) {
      return <AuthModal />;
    }

    // On Web: Prioritize Landing Page for new / unauthenticated visitors
    if (!showAuthModal) {
      return (
        <>
          <LandingPage
            onEnterApp={() => {
              setShowAuthModal(true);
              pushPageRoute(['login']);
            }}
            onOpenDownload={(tab) => {
              const targetTab = tab === 'pc' ? 'pc' : 'mobile';
              setInstallModalTab(targetTab);
              setIsDesktopModalOpen(true);
              pushPageRoute(['landing', 'install', targetTab]);
            }}
            onOpenRules={handleOpenRulesManually}
            isLoggedIn={false}
            deferredPrompt={deferredInstallPrompt}
          />
          {isDesktopModalOpen && (
            <DesktopInstallModal
              isOpen={isDesktopModalOpen}
              onClose={() => {
                setIsDesktopModalOpen(false);
                pushPageRoute(['landing']);
              }}
              deferredPrompt={deferredInstallPrompt}
              initialTab={installModalTab}
              basePage="landing"
              onPwaInstalled={() => {
                setDeferredInstallPrompt(null);
                setIsDesktopModalOpen(false);
                pushPageRoute(['landing']);
              }}
            />
          )}
          {/* Rules / Terms of Service Modal */}
          {isRulesOpen && (
            <RulesModal
              isOpen={isRulesOpen}
              isMandatory={false}
              onAccept={handleAcceptRules}
              onClose={() => setIsRulesOpen(false)}
            />
          )}
        </>
      );
    }

    // Visitor clicked to log in or register -> Show AuthModal with easy back button to Landing Page
    return (
      <AuthModal
        onBackToLanding={() => {
          setShowAuthModal(false);
          setIsLandingTab(true);
          pushPageRoute(['landing']);
        }}
      />
    );
  }

  const isDev = isDevUser(currentUser.email);

  const renderIncomingTransferNoticeCard = (compactMobile: boolean) => {
    if (!incomingTransferNotice || activeTab === 'receive') return null;
    return (
      <div
        className={`pointer-events-auto w-full bg-slate-900/95 border-2 border-emerald-500/70 rounded-2xl shadow-2xl shadow-emerald-950/50 backdrop-blur-xl flex flex-col gap-2.5 ${
          compactMobile
            ? 'p-3 animate-in slide-in-from-top-4 fade-in duration-200'
            : 'p-4 animate-in slide-in-from-bottom-5 fade-in duration-200'
        }`}
      >
        <div className="flex items-start gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/40">
            {incomingTransferNotice.textContent ? (
              <MessageSquareText className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse text-emerald-300" />
            ) : (
              <Download className="w-4 h-4 sm:w-5 sm:h-5 animate-bounce" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-white truncate">
                  {incomingTransferNotice.senderName}
                </span>
                <span className="text-[10px] text-slate-400 truncate">
                  ({incomingTransferNotice.senderDevice})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIncomingTransferNotice(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer shrink-0"
                title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                {incomingTransferNotice.textContent
                  ? pick('Tin nhắn từ tab Gửi', 'Message from Send tab', '来自发送页的消息')
                  : pick('Tệp tin từ tab Gửi', 'File from Send tab', '来自发送页的文件')}
              </span>
            </div>
          </div>
        </div>

        {incomingTransferNotice.textContent && (
          <div
            className={`p-2.5 sm:p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-xs sm:text-sm text-slate-100 whitespace-pre-wrap break-words leading-relaxed overflow-y-auto scrollbar-thin select-text ${
              compactMobile ? 'max-h-20' : 'max-h-36'
            }`}
          >
            {renderClickableText(
              incomingTransferNotice.textContent,
              false,
              'text-emerald-400 underline font-semibold hover:text-emerald-300 inline-flex items-center gap-1'
            )}
          </div>
        )}

        {incomingTransferNotice.fileName && (
          <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200 truncate flex items-center justify-between gap-2">
            <span className="font-semibold text-white truncate">{incomingTransferNotice.fileName}</span>
            {incomingTransferNotice.fileSize && (
              <span className="text-[11px] text-slate-400 shrink-0 font-mono tabular-nums">
                {formatFileSize(incomingTransferNotice.fileSize)}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2 pt-0.5">
          {incomingTransferNotice.textContent && (
            <button
              type="button"
              onClick={() => {
                if (incomingTransferNotice.textContent) {
                  navigator.clipboard.writeText(incomingTransferNotice.textContent);
                  setCopiedNoticeText(true);
                  setTimeout(() => setCopiedNoticeText(false), 2000);
                }
              }}
              className="py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
              title={pick('Sao chép toàn bộ nội dung tin nhắn vào bộ nhớ tạm', 'Copy full message content to clipboard', '复制全部消息内容到剪贴板')}
            >
              {copiedNoticeText ? (
                <>
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">{pick('Đã chép!', 'Copied!', '已复制！')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>{pick('Sao chép', 'Copy', '复制')}</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              try {
                await updateDoc(doc(db, 'transfers', incomingTransferNotice.id), { status: 'completed' });
              } catch (e) {
                console.warn('Mark read error:', e);
              }
              setIncomingTransferNotice(null);
            }}
            className="py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{incomingTransferNotice.textContent ? pick('Đã xem', 'Mark seen', '已查看') : pick('Nhận tệp', 'Receive file', '接收文件')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleTabChange('receive');
              setIncomingTransferNotice(null);
            }}
            className="flex-1 py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium text-center transition-all cursor-pointer truncate"
          >
            {pick('Xem trong tab Nhận →', 'View in Receive tab →', '在接收页查看 →')}
          </button>
        </div>
      </div>
    );
  };

  const renderChatNotificationCard = (compactMobile: boolean) => {
    if (!chatNotification || activeTab === 'chat') return null;
    return (
      <div
        className={`pointer-events-auto w-full bg-slate-900/95 border border-emerald-500/50 rounded-2xl shadow-2xl backdrop-blur-xl flex items-start gap-3 ${
          compactMobile
            ? 'p-3 animate-in slide-in-from-top-3 fade-in duration-200'
            : 'p-3.5 animate-in slide-in-from-bottom-4 fade-in duration-200'
        }`}
      >
        <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
          <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 animate-bounce" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-300 truncate">
              {pick('{name} vừa nhắn:', '{name} sent a message:', '{name} 发来消息：').replace('{name}', chatNotification.senderName)}
            </span>
            <button
              type="button"
              onClick={() => setChatNotification(null)}
              className="text-slate-400 hover:text-white p-0.5 rounded-lg cursor-pointer shrink-0"
              title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-200 truncate mt-0.5 font-medium">
            {chatNotification.text}
          </p>
          <button
            type="button"
            onClick={() => {
              handleTabChange('chat');
              setChatNotification(null);
            }}
            className="mt-1.5 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
          >
            <span>{pick('Mở phòng chat xem ngay →', 'Open chat room now →', '立即打开聊天室 →')}</span>
          </button>
        </div>
      </div>
    );
  };

  // Render Dedicated Mobile Native Layout if in Mobile mode
  if (isMobileMode) {
    return (
      <>
        <MobileLayout
          activeTab={activeTab}
          onTabChange={handleTabChange}
          isSettingsOpen={isSettingsOpen}
          onOpenSettings={handleOpenSettings}
          onCloseSettings={handleCloseSettings}
          settingsInitialTab={settingsInitialTab}
          settingsBadgeOpen={settingsBadgeOpen}
          onOpenAchievementsPage={handleOpenAchievementsPage}
          onToggleViewMode={handleToggleViewMode}
          onOpenRules={handleOpenRulesManually}
          onOpenDevConsole={handleOpenDevConsole}
          onOpenDevPage={handleOpenDevPage}
          unreadMessagesCount={unreadMessagesCount}
          onResetUnreadChat={() => setUnreadMessagesCount(0)}
          onOpenInstall={() => {
            setInstallModalTab('mobile');
            if (deferredInstallPrompt) {
              deferredInstallPrompt.prompt().then((res: any) => {
                if (res?.outcome === 'accepted') {
                  setDeferredInstallPrompt(null);
                }
              }).catch(() => {
                setIsDesktopModalOpen(true);
                pushPageRoute([activeTab, 'install', 'mobile']);
              });
            } else {
              setIsDesktopModalOpen(true);
              pushPageRoute([activeTab, 'install', 'mobile']);
            }
          }}
        />

        {/* DEV Cloud Audit & Progressive Moderation Modal on Mobile */}
        {isDevConsoleOpen && (
          <DevCloudConsoleModal
            isOpen={isDevConsoleOpen}
            onClose={handleCloseDevConsole}
            basePage={activeTab}
            initialTab={devConsoleInitialTab}
            onSwitchToStandalone={() => {
              setIsDevConsoleOpen(false);
              pushPageRoute(['datastore']);
              setIsDatastorePage(true);
            }}
          />
        )}

        {/* First-Time Google Sign-In Display Name Setup Modal */}
        {isGoogleDisplayNameOpen && (
          <GoogleDisplayNameModal
            isOpen={isGoogleDisplayNameOpen}
            onClose={() => setIsGoogleDisplayNameOpen(false)}
          />
        )}

        {/* Roblox-Style Moderation & Ban Notice Window */}
        <RobloxModerationModal
          onOpenRules={handleOpenRulesManually}
        />

        {/* Community Rules & Terms of Service Modal */}
        {isRulesOpen && (
          <RulesModal
            isOpen={isRulesOpen}
            isMandatory={isMandatoryRules}
            onAccept={handleAcceptRules}
            onClose={() => {
              if (!isMandatoryRules) {
                setIsRulesOpen(false);
              }
            }}
          />
        )}

        {/* Universal App Center (Điện Thoại & Máy Tính) on Mobile */}
        {isDesktopModalOpen && (
          <DesktopInstallModal
            isOpen={isDesktopModalOpen}
            onClose={() => {
              setIsDesktopModalOpen(false);
              pushPageRoute([activeTab]);
            }}
            deferredPrompt={deferredInstallPrompt}
            initialTab={installModalTab}
            basePage={activeTab}
            onPwaInstalled={() => {
              setDeferredInstallPrompt(null);
              setIsDesktopModalOpen(false);
              pushPageRoute([activeTab]);
            }}
          />
        )}

        {/* Mobile Top Notification Bar (Heads-up Alerts for Chat Bubbles, Incoming Transfers, & Toast) */}
        {(activeToast || (chatNotification && activeTab !== 'chat') || (incomingTransferNotice && activeTab !== 'receive')) && (
          <div
            className="fixed top-2 left-2.5 right-2.5 z-[999999] flex flex-col gap-2 pointer-events-none max-w-md mx-auto"
            style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
          >
            {activeToast && (
              <div
                className={`pointer-events-auto flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border backdrop-blur-xl shadow-2xl animate-in fade-in slide-in-from-top-4 duration-200 ${
                  activeToast.type === 'error'
                    ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
                    : activeToast.type === 'info'
                    ? 'bg-slate-900/95 border-sky-500/50 text-sky-100'
                    : 'bg-slate-900/95 border-emerald-500/50 text-emerald-100'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                    activeToast.type === 'error'
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                      : activeToast.type === 'info'
                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  }`}
                >
                  {activeToast.type === 'error' ? (
                    <ShieldAlert className="w-4 h-4" />
                  ) : (
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  )}
                </div>
                <p className="text-xs font-semibold truncate flex-1 leading-snug">
                  {activeToast.text}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveToast(null)}
                  className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800/60 cursor-pointer shrink-0"
                  title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {renderChatNotificationCard(true)}
            {renderIncomingTransferNoticeCard(true)}
          </div>
        )}

        <PerfDebugWidget />
      </>
    );
  }

  return (
    <div className="w-full h-[100dvh] max-h-[100dvh] flex flex-col bg-slate-950 text-slate-100 selection:bg-emerald-500 selection:text-slate-900 relative overflow-hidden">
      {/* Living Dynamic Silk Wave Ribbons & Floating Luminescent Starlight Background */}
      <SilkFabricBackground className="fixed inset-0 pointer-events-none -z-10" intensity="normal" showParticles={true} showGrid={true} />

      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onOpenSettings={handleOpenSettings}
        onOpenRules={handleOpenRulesManually}
        onOpenDevConsole={handleOpenDevConsole}
        onToggleViewMode={handleToggleViewMode}
        onOpenDevPage={handleOpenDevPage}
        incomingCount={incomingCount}
        unreadMessagesCount={unreadMessagesCount}
      />

      {/* Desktop Bottom-Left Notification Dock: Floating Chat Bubble, Incoming Transfers & Toast */}
      {(activeToast || (chatNotification && activeTab !== 'chat') || (incomingTransferNotice && activeTab !== 'receive')) && (
        <div className="fixed bottom-20 md:bottom-5 left-4 sm:left-6 z-[999999] flex flex-col gap-3 w-[calc(100vw-2rem)] max-w-sm sm:max-w-md pointer-events-none">
          {renderChatNotificationCard(false)}
          {renderIncomingTransferNoticeCard(false)}
          {activeToast && (
            <div
              className={`pointer-events-auto shadow-2xl rounded-2xl px-4 py-3 flex items-center gap-3 backdrop-blur-xl transition-all border animate-in fade-in slide-in-from-bottom-4 duration-200 ${
                activeToast.type === 'error'
                  ? 'bg-[#180a10]/95 border-rose-500/60 text-rose-100 shadow-rose-950/60'
                  : activeToast.type === 'info'
                  ? 'bg-[#0a1424]/95 border-sky-500/60 text-sky-100 shadow-sky-950/60'
                  : 'bg-[#08121a]/95 border-emerald-500/60 text-emerald-100 shadow-emerald-950/60'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                  activeToast.type === 'error'
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                    : activeToast.type === 'info'
                    ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                }`}
              >
                {activeToast.type === 'error' ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold truncate flex-1 leading-snug">
                {activeToast.text}
              </p>
              <button
                type="button"
                onClick={() => setActiveToast(null)}
                className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800/60 cursor-pointer shrink-0"
                title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Area: Giữ layout cố định, cách ly DOM bằng content-visibility và CSS containment để chuyển tab 60 FPS < 25ms */}
      <main className="flex-1 min-h-0 w-full relative overflow-hidden">
        <React.Suspense fallback={
          <div className="w-full h-full flex flex-col items-center justify-center p-12 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
            <span className="text-xs font-mono">{pick('Đang tải mô-đun siêu tốc...', 'Loading high-speed module...', '正在加载高速模块...')}</span>
          </div>
        }>
          {visitedTabs.has('send') && (
            <div 
              onScroll={(e) => notifyScrolling(e.currentTarget)}
              style={{ 
                contain: activeTab === 'send' ? 'layout paint' : 'strict',
                contentVisibility: activeTab === 'send' ? 'visible' : 'hidden'
              }}
              className={`w-full h-full flex flex-col overflow-y-auto smooth-scroll-pane pb-20 md:pb-6 transition-opacity duration-100 ${
                activeTab === 'send' 
                  ? 'relative z-10 opacity-100 pointer-events-auto visible' 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <SendView />
            </div>
          )}

          {visitedTabs.has('receive') && (
            <div 
              onScroll={(e) => notifyScrolling(e.currentTarget)}
              style={{ 
                contain: activeTab === 'receive' ? 'layout paint' : 'strict',
                contentVisibility: activeTab === 'receive' ? 'visible' : 'hidden'
              }}
              className={`w-full h-full flex flex-col overflow-y-auto smooth-scroll-pane pb-20 md:pb-6 transition-opacity duration-100 ${
                activeTab === 'receive' 
                  ? 'relative z-10 opacity-100 pointer-events-auto visible' 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <ReceiveView />
            </div>
          )}

          {visitedTabs.has('drive') && (
            <div 
              onScroll={(e) => notifyScrolling(e.currentTarget)}
              style={{ 
                contain: activeTab === 'drive' ? 'layout paint' : 'strict',
                contentVisibility: activeTab === 'drive' ? 'visible' : 'hidden'
              }}
              className={`w-full h-full flex flex-col overflow-y-auto smooth-scroll-pane pb-20 md:pb-6 transition-opacity duration-100 ${
                activeTab === 'drive' 
                  ? 'relative z-10 opacity-100 pointer-events-auto visible' 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <CloudDriveView />
            </div>
          )}

          {visitedTabs.has('chat') && (
            <div 
              style={{ 
                contain: activeTab === 'chat' ? 'layout paint' : 'strict',
                contentVisibility: activeTab === 'chat' ? 'visible' : 'hidden'
              }}
              className={`w-full h-full flex flex-col overflow-hidden pb-16 md:pb-0 transition-opacity duration-100 ${
                activeTab === 'chat' 
                  ? 'relative z-10 opacity-100 pointer-events-auto visible' 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <ChatRoomView />
            </div>
          )}
        </React.Suspense>
      </main>

      {/* Settings Modal (opened via gear icon) */}
      {isSettingsOpen && (
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={handleCloseSettings}
          onOpenRules={handleOpenRulesManually}
          onOpenDevConsole={handleOpenDevConsole}
          onOpenDevPage={() => {
            setIsSettingsOpen(false);
            pushPageRoute(['datastore']);
            setIsDatastorePage(true);
          }}
          onOpenAchievementsPage={handleOpenAchievementsPage}
          basePage={activeTab}
          initialTab={settingsInitialTab}
          initialBadgePickerOpen={settingsBadgeOpen}
          showDataChannelAvatars={showDataChannelAvatars}
        />
      )}

      {/* Modal Kho 4 Avatar Kênh Lưu Trữ DataStorage */}
      {isStorageAvatarsModalOpen && (
        <DataStorageAvatarsModal
          isOpen={isStorageAvatarsModalOpen}
          onClose={() => {
            setIsStorageAvatarsModalOpen(false);
            pushPageRoute([activeTab]);
          }}
        />
      )}

      {/* DEV Cloud Audit & Progressive Moderation Modal */}
      {isDevConsoleOpen && (
        <DevCloudConsoleModal
          isOpen={isDevConsoleOpen}
          onClose={handleCloseDevConsole}
          basePage={activeTab}
          initialTab={devConsoleInitialTab}
          onSwitchToStandalone={() => {
            setIsDevConsoleOpen(false);
            pushPageRoute(['datastore']);
            setIsDatastorePage(true);
          }}
        />
      )}

      {/* First-Time Google Sign-In Display Name Setup Modal */}
      {isGoogleDisplayNameOpen && (
        <GoogleDisplayNameModal
          isOpen={isGoogleDisplayNameOpen}
          onClose={() => setIsGoogleDisplayNameOpen(false)}
        />
      )}

      {/* Roblox-Style Moderation & Ban Notice Window */}
      <RobloxModerationModal
        onOpenRules={handleOpenRulesManually}
      />

      {/* Community Rules & Terms of Service Modal */}
      {isRulesOpen && (
        <RulesModal
          isOpen={isRulesOpen}
          isMandatory={isMandatoryRules}
          onAccept={handleAcceptRules}
          onClose={() => {
            if (!isMandatoryRules) {
              setIsRulesOpen(false);
            }
          }}
        />
      )}
      {/* Interactive Error Chat Assistant Modal */}
      {errorChatInfo && (
        <ErrorChatAssistantModal
          fileName={errorChatInfo.fileName}
          errorMessage={errorChatInfo.errorMessage}
          diagnosticInfo={errorChatInfo.diagnosticInfo}
          onRetry={errorChatInfo.onRetry}
          onDirectCDN={errorChatInfo.onDirectCDN}
          onClose={() => setErrorChatInfo(null)}
        />
      )}

      {/* Toast notifications are rendered in the bottom-left dock above */}
      {/* Desktop App Center (.exe & PWA 1-Click Install) */}
      {isDesktopModalOpen && (
        <DesktopInstallModal
          isOpen={isDesktopModalOpen}
          onClose={() => {
            setIsDesktopModalOpen(false);
            pushPageRoute([activeTab]);
          }}
          deferredPrompt={deferredInstallPrompt}
          initialTab={installModalTab}
          basePage={activeTab}
          onPwaInstalled={() => {
            setDeferredInstallPrompt(null);
            setIsDesktopModalOpen(false);
            pushPageRoute([activeTab]);
          }}
        />
      )}
      {/* Desktop Auth Sync Modal (Đồng bộ tài khoản từ Web sang Desktop) */}
      {isDesktopSyncOpen && (
        <DesktopSyncModal
          isOpen={isDesktopSyncOpen}
          onClose={() => {
            setIsDesktopSyncOpen(false);
            pushPageRoute([activeTab]);
          }}
          initialCode={urlSyncCode}
        />
      )}

      {/* Raw Performance Debug Widget */}
      <PerfDebugWidget />
    </div>
  );
}

import { AppHealthCheck } from './components/AppHealthCheck';

export default function App() {
  const initialLang = typeof window !== 'undefined' ? normalizeLanguageCode(localStorage.getItem('app_language')) : 'vi';
  return (
    <LanguageProvider>
      <AppHealthCheck>
        <AuthProvider>
          <AchievementProvider>
            <React.Suspense fallback={
              <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
                <span className="text-xs text-slate-400 font-mono">{pickLang(initialLang, 'Đang khởi chạy ClSend...', 'Starting ClSend...', '正在启动 ClSend...')}</span>
              </div>
            }>
              <MainApp />
            </React.Suspense>
            <AchievementToastContainer />
          </AchievementProvider>
        </AuthProvider>
      </AppHealthCheck>
    </LanguageProvider>
  );
}
