import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { AchievementStats } from '../types';
import {
  PROFILE_BADGES,
  ProfileBadgeDef,
  getBadgeById,
  getBadgeLabel,
} from '../utils/badges';
import {
  ACHIEVEMENTS_100_BASELINE_VERSION,
  computeUnlockedBadgeIds,
  registerAchievementUnlockListener,
  seedAchievementMemoryCache,
  syncRetroactiveAchievements,
} from '../utils/achievements';
import {
  AchievementLevelInfo,
  AchievementProgressOverride,
  computeAchievementLevel,
  resolveAchievements100,
} from '../data/achievements100';
import { isDevUser } from '../utils/devModeration';
import { playReceiveSound } from '../utils/sound';

export interface AchievementToastItem {
  toastId: string;
  badge: ProfileBadgeDef;
  unlockedAt: number;
}

interface AchievementContextType {
  unlockedBadgeIds: string[];
  achievementStats: AchievementStats;
  achievements100Progress: Record<string, AchievementProgressOverride>;
  unlocked100Count: number;
  earned100Xp: number;
  achievementLevel: AchievementLevelInfo;
  isWebAdmin: boolean;
  isVerified: boolean;
  isDev: boolean;
  toastQueue: AchievementToastItem[];
  dismissToast: (toastId: string) => void;
  equipFromToast: (badge: ProfileBadgeDef, toastId: string) => Promise<void>;
}

const AchievementContext = createContext<AchievementContextType | undefined>(undefined);

export const AchievementProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, settings, updateSettings } = useAuth();
  const { currentLang } = useLanguage();

  const uid = currentUser?.uid || '';
  const isDev = isDevUser(currentUser?.email || userProfile?.email || userProfile?.linkedEmail);

  const [liveUserDoc, setLiveUserDoc] = useState<Record<string, any> | null>(null);
  const [toastQueue, setToastQueue] = useState<AchievementToastItem[]>([]);

  const hydratedUidRef = useRef<string | null>(null);
  const knownUnlockedRef = useRef<Set<string>>(new Set());
  const prevWebAdminRef = useRef<boolean | null>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((toastId: string) => {
    const timer = toastTimersRef.current.get(toastId);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(toastId);
    }
    setToastQueue((prev) => prev.filter((item) => item.toastId !== toastId));
  }, []);

  const pushToast = useCallback(
    (badge: ProfileBadgeDef) => {
      const toastId = `${badge.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToastQueue((prev) => {
        if (prev.some((item) => item.badge.id === badge.id)) {
          return prev;
        }
        return [...prev.slice(-2), { toastId, badge, unlockedAt: Date.now() }];
      });

      if (settings?.soundEnabled) {
        playReceiveSound();
      }

      const timer = setTimeout(() => {
        toastTimersRef.current.delete(toastId);
        setToastQueue((prev) => prev.filter((item) => item.toastId !== toastId));
      }, 5800);
      toastTimersRef.current.set(toastId, timer);
    },
    [settings?.soundEnabled]
  );

  // Reset tracking when switching accounts or logging out
  useEffect(() => {
    if (!uid) {
      hydratedUidRef.current = null;
      knownUnlockedRef.current = new Set();
      prevWebAdminRef.current = null;
      setLiveUserDoc(null);
      setToastQueue([]);
      return;
    }

    if (hydratedUidRef.current !== uid) {
      hydratedUidRef.current = null;
      knownUnlockedRef.current = new Set();
      prevWebAdminRef.current = null;
      setLiveUserDoc(null);
    }
  }, [uid]);

  const isVerified = useMemo(() => {
    const u = liveUserDoc || {};
    const linkedEmail = currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_');
    return Boolean(
      userProfile?.isEmailVerified ||
        userProfile?.isPhoneVerified ||
        userProfile?.linkedEmail ||
        userProfile?.phone ||
        userProfile?.linkedPhone ||
        u.isEmailVerified ||
        u.isPhoneVerified ||
        u.linkedEmail ||
        u.phone ||
        u.linkedPhone ||
        linkedEmail ||
        currentUser?.phone
    );
  }, [liveUserDoc, userProfile, currentUser]);

  const isWebAdmin = useMemo(() => {
    if (liveUserDoc && liveUserDoc.isWebAdmin !== undefined) {
      return Boolean(liveUserDoc.isWebAdmin);
    }
    return Boolean(userProfile?.isWebAdmin);
  }, [liveUserDoc, userProfile?.isWebAdmin]);

  const achievementStats = useMemo<AchievementStats>(() => {
    const dbStats = liveUserDoc?.achievementStats || {};
    const profStats = userProfile?.achievementStats || {};
    return {
      messagesSent: Math.max(Number(dbStats.messagesSent || 0), Number(profStats.messagesSent || 0)),
      gifsSent: Math.max(Number(dbStats.gifsSent || 0), Number(profStats.gifsSent || 0)),
      cloudUploads: Math.max(Number(dbStats.cloudUploads || 0), Number(profStats.cloudUploads || 0)),
      p2pTransfers: Math.max(Number(dbStats.p2pTransfers || 0), Number(profStats.p2pTransfers || 0)),
      filesTransferred: Math.max(Number(dbStats.filesTransferred || 0), Number(profStats.filesTransferred || 0)),
      nightActions: Math.max(Number(dbStats.nightActions || 0), Number(profStats.nightActions || 0)),
      roomsJoinedOrCreated: Math.max(Number(dbStats.roomsJoinedOrCreated || 0), Number(profStats.roomsJoinedOrCreated || 0)),
      totalActions: Math.max(Number(dbStats.totalActions || 0), Number(profStats.totalActions || 0)),
      lastUpdatedAt: dbStats.lastUpdatedAt || profStats.lastUpdatedAt,
    };
  }, [liveUserDoc?.achievementStats, userProfile?.achievementStats]);

  const unlockedBadgeIds = useMemo(() => {
    const combinedRaw = Array.from(
      new Set([
        ...(Array.isArray(userProfile?.unlockedBadgeIds) ? userProfile.unlockedBadgeIds : []),
        ...(Array.isArray(liveUserDoc?.unlockedBadgeIds) ? liveUserDoc.unlockedBadgeIds : []),
      ])
    );
    return computeUnlockedBadgeIds({
      isDev,
      isWebAdmin,
      isVerified,
      unlockedBadgeIds: combinedRaw,
      stats: achievementStats,
    });
  }, [userProfile?.unlockedBadgeIds, liveUserDoc?.unlockedBadgeIds, isDev, isWebAdmin, isVerified, achievementStats]);

  const achievements100Progress = useMemo<Record<string, AchievementProgressOverride>>(() => {
    const dbMap =
      Number(liveUserDoc?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
        ? liveUserDoc?.achievements100Progress || {}
        : {};
    const profMap =
      Number((userProfile as any)?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
        ? userProfile?.achievements100Progress || {}
        : {};
    const keys = new Set([...Object.keys(dbMap), ...Object.keys(profMap)]);
    const merged: Record<string, AchievementProgressOverride> = {};
    keys.forEach((id) => {
      const a = dbMap[id];
      const b = profMap[id];
      const cur = Math.max(Number(a?.current || 0), Number(b?.current || 0));
      const unlockedAt = a?.unlockedAt || b?.unlockedAt || null;
      if (cur > 0 || unlockedAt) {
        merged[id] = { current: cur, unlockedAt };
      }
    });
    return merged;
  }, [liveUserDoc?.achievements100Progress, liveUserDoc?.achievements100Version, userProfile?.achievements100Progress, (userProfile as any)?.achievements100Version]);

  const { unlocked100Count, earned100Xp, achievementLevel } = useMemo(() => {
    const list = resolveAchievements100(achievements100Progress);
    let unlocked = 0;
    let xp = 0;
    for (const item of list) {
      if (item.isUnlocked) {
        unlocked += 1;
        xp += item.xp;
      }
    }
    return {
      unlocked100Count: unlocked,
      earned100Xp: xp,
      achievementLevel: computeAchievementLevel(xp),
    };
  }, [achievements100Progress]);

  // Listen to local activity unlock events immediately
  useEffect(() => {
    if (!uid) return;
    const unsub = registerAchievementUnlockListener((ev) => {
      if (ev.uid !== uid) return;
      if (!knownUnlockedRef.current.has(ev.badge.id)) {
        knownUnlockedRef.current.add(ev.badge.id);
        pushToast(ev.badge);
      }
      setLiveUserDoc((prev) => ({
        ...(prev || {}),
        achievementStats: ev.stats,
        unlockedBadgeIds: ev.unlockedBadgeIds,
      }));
    });
    return () => unsub();
  }, [uid, pushToast]);

  // Subscribe to users/{uid} in real time to catch remote Owner promotions (Web Admin) & cross-tab sync
  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as Record<string, any>) : {};
        setLiveUserDoc(data);

        const nextIsWebAdmin = Boolean(data.isWebAdmin);
        const nextVerified = Boolean(
          data.isEmailVerified ||
            data.isPhoneVerified ||
            data.linkedEmail ||
            data.phone ||
            data.linkedPhone ||
            userProfile?.isEmailVerified ||
            userProfile?.isPhoneVerified ||
            (currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_'))
        );

        const nextUnlocked = computeUnlockedBadgeIds({
          isDev,
          isWebAdmin: nextIsWebAdmin,
          isVerified: nextVerified,
          unlockedBadgeIds: Array.isArray(data.unlockedBadgeIds) ? data.unlockedBadgeIds : [],
          stats: data.achievementStats || {},
        });

        const dbVersion = Number(data.achievements100Version || 0);
        const safe100Progress =
          dbVersion >= ACHIEVEMENTS_100_BASELINE_VERSION ? data.achievements100Progress || {} : {};

        seedAchievementMemoryCache(uid, {
          stats: data.achievementStats || {},
          unlockedBadgeIds: nextUnlocked,
          achievementUnlockedAt: data.achievementUnlockedAt || {},
          achievements100Progress: safe100Progress,
          achievements100Version: dbVersion,
          isDev,
          isWebAdmin: nextIsWebAdmin,
          isVerified: nextVerified,
        });

        // Initial hydration for this UID: seed quietly without spamming refresh toasts
        if (hydratedUidRef.current !== uid) {
          hydratedUidRef.current = uid;
          knownUnlockedRef.current = new Set(nextUnlocked);
          prevWebAdminRef.current = nextIsWebAdmin;
          syncRetroactiveAchievements(uid, {
            isDev,
            isWebAdmin: nextIsWebAdmin,
            isVerified: nextVerified,
            stats: data.achievementStats || {},
            unlockedBadgeIds: nextUnlocked,
            achievements100Version: dbVersion,
          }).catch(() => {});
          return;
        }

        // If Owner revoked Web Admin, unequip if currently worn
        if (prevWebAdminRef.current === true && !nextIsWebAdmin) {
          knownUnlockedRef.current.delete('web_admin');
          if (settings?.equippedBadgeId === 'web_admin') {
            updateSettings({ equippedBadgeId: null }).catch(() => {});
          }
        }
        prevWebAdminRef.current = nextIsWebAdmin;

        // Detect newly unlocked badges during active session (including remote Web Admin grant!)
        for (const id of nextUnlocked) {
          if (!knownUnlockedRef.current.has(id)) {
            knownUnlockedRef.current.add(id);
            const badge = getBadgeById(id);
            if (badge) {
              pushToast(badge);
            }
          }
        }
      },
      (err) => {
        console.warn('Achievement listener notice:', err);
      }
    );

    return () => unsub();
  }, [uid, isDev, userProfile?.isEmailVerified, userProfile?.isPhoneVerified, currentUser?.email, settings?.equippedBadgeId, updateSettings, pushToast]);

  // Also detect newly verified email/phone while user is logged in
  useEffect(() => {
    if (!uid || hydratedUidRef.current !== uid) return;
    if (isVerified && !knownUnlockedRef.current.has('zero_trust')) {
      knownUnlockedRef.current.add('zero_trust');
      const badge = getBadgeById('zero_trust');
      if (badge) pushToast(badge);
      syncRetroactiveAchievements(uid, {
        isDev,
        isWebAdmin,
        isVerified,
        stats: achievementStats,
        unlockedBadgeIds,
      }).catch(() => {});
    }
  }, [uid, isVerified, isDev, isWebAdmin, achievementStats, unlockedBadgeIds, pushToast]);

  const equipFromToast = useCallback(
    async (badge: ProfileBadgeDef, toastId: string) => {
      const label = getBadgeLabel(badge, currentLang);
      await updateSettings({
        equippedBadgeId: badge.id,
        customBadgeText: label,
      });
      dismissToast(toastId);
    },
    [currentLang, updateSettings, dismissToast]
  );

  const value = useMemo<AchievementContextType>(
    () => ({
      unlockedBadgeIds,
      achievementStats,
      achievements100Progress,
      unlocked100Count,
      earned100Xp,
      achievementLevel,
      isWebAdmin,
      isVerified,
      isDev,
      toastQueue,
      dismissToast,
      equipFromToast,
    }),
    [unlockedBadgeIds, achievementStats, achievements100Progress, unlocked100Count, earned100Xp, achievementLevel, isWebAdmin, isVerified, isDev, toastQueue, dismissToast, equipFromToast]
  );

  return <AchievementContext.Provider value={value}>{children}</AchievementContext.Provider>;
};

export const useAchievements = (): AchievementContextType => {
  const ctx = useContext(AchievementContext);
  if (!ctx) {
    return {
      unlockedBadgeIds: [],
      achievementStats: {},
      achievements100Progress: {},
      unlocked100Count: 0,
      earned100Xp: 0,
      achievementLevel: computeAchievementLevel(0),
      isWebAdmin: false,
      isVerified: false,
      isDev: false,
      toastQueue: [],
      dismissToast: () => {},
      equipFromToast: async () => {},
    };
  }
  return ctx;
};
