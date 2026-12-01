import React from 'react';
import { ChatRoom, RoomMember } from '../types';
import { Users, Search, Crown, MessageCircle, ChevronRight } from 'lucide-react';
import { isDevUser } from '../../utils/devModeration';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { DirectPeerInput } from '../../utils/chatPreferences';

interface RoomMembersViewProps {
  room: ChatRoom;
  membersList: RoomMember[];
  subSearchQuery: string;
  onSetSubSearchQuery: (q: string) => void;
  currentUserUid: string;
  currentUserEmail?: string;
  memberMetaMap?: Record<string, any>;
  memberNamesMap?: Record<string, string>;
  onOpenUserProfile?: (user: any) => void;
  onStartDirectMessage?: (peer: DirectPeerInput) => void;
}

export const RoomMembersView: React.FC<RoomMembersViewProps> = ({
  room,
  membersList,
  subSearchQuery,
  onSetSubSearchQuery,
  currentUserUid,
  currentUserEmail,
  memberMetaMap,
  memberNamesMap,
  onOpenUserProfile,
  onStartDirectMessage,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  return (
    <div className="p-3.5 space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={subSearchQuery}
          onChange={(e) => onSetSubSearchQuery(e.target.value)}
          placeholder={pick('Tìm thành viên...', 'Search members...', '搜索成员...')}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="space-y-1">
        {membersList
          .filter((m) => {
            const q = subSearchQuery.trim().toLowerCase();
            if (!q) return true;
            const liveName = (memberNamesMap?.[m.uid] || m.displayName || '').toLowerCase();
            return liveName.includes(q) || (m.deviceName || '').toLowerCase().includes(q);
          })
          .map((m, idx) => {
            const isSelf = m.uid === currentUserUid;
            const meta = memberMetaMap?.[m.uid];
            const liveName = memberNamesMap?.[m.uid] || meta?.displayName || m.displayName;
            const liveAvatar = meta?.avatarUrl || (m as any).customAvatarUrl;
            const liveColor = meta?.avatarColor || m.avatarColor || '#3b82f6';
            const isOnline = isSelf || Boolean(meta?.isOnline);
            const isMemberDev =
              m.isDev ||
              meta?.isDev ||
              isDevUser(m.email) ||
              (isSelf && isDevUser(currentUserEmail));
            const isRoomOwner =
              m.role === 'owner' || m.uid === room.ownerId || m.uid === room.createdBy;

            return (
              <div
                key={m.uid || idx}
                className="p-2 rounded-lg hover:bg-slate-900/80 transition-colors flex items-center justify-between gap-2 group"
              >
                <div
                  className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                    !isSelf && onOpenUserProfile ? 'cursor-pointer' : ''
                  }`}
                  onClick={() => {
                    if (!isSelf && onOpenUserProfile) {
                      onOpenUserProfile({
                        uid: m.uid,
                        displayName: liveName,
                        email: m.email || meta?.email,
                        avatarUrl: liveAvatar,
                        avatarColor: liveColor,
                        isOnline,
                        deviceName: m.deviceName || meta?.deviceName,
                        deviceType: meta?.deviceType,
                        bannerUrl: meta?.bannerUrl,
                        customBio: meta?.customBio,
                        customBadgeText: meta?.customBadgeText,
                        equippedBadgeId: meta?.equippedBadgeId,
                        createdAt: meta?.createdAt,
                        isDev: isMemberDev,
                        isWebAdmin: Boolean(m.isWebAdmin || meta?.isWebAdmin),
                      });
                    }
                  }}
                >
                  <div className="relative shrink-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs overflow-hidden border border-white/10"
                      style={{ backgroundColor: liveColor }}
                    >
                      {liveAvatar ? (
                        <img
                          src={liveAvatar}
                          alt={liveName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : isMemberDev ? (
                        <Crown className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                      ) : (
                        <span>{(liveName || 'U').charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    {isOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-950" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-white truncate">
                        {liveName}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] text-slate-400 shrink-0">
                          ({pick('Bạn', 'You', '你')})
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-400 truncate">
                      {isMemberDev
                        ? 'DEV'
                        : isRoomOwner
                        ? pick('Trưởng phòng', 'Owner', '房主')
                        : m.deviceName || pick('Thành viên', 'Member', '成员')}
                    </p>
                  </div>
                </div>

                {!isSelf && onStartDirectMessage && m.uid && (
                  <button
                    type="button"
                    onClick={() =>
                      onStartDirectMessage({
                        uid: m.uid,
                        displayName: liveName,
                        email: m.email || meta?.email,
                        avatarUrl: liveAvatar,
                        avatarColor: liveColor,
                        deviceName: m.deviceName || meta?.deviceName,
                        isDev: isMemberDev,
                        isWebAdmin: Boolean(m.isWebAdmin || meta?.isWebAdmin),
                      })
                    }
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                    title={pick('Nhắn tin riêng', 'Send direct message', '发送私信')}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
};

interface RoomMutualGroupsViewProps {
  mutualGroups: ChatRoom[];
  variant: 'docked' | 'modal';
  onSelectRoom?: (roomId: string) => void;
  onClose: () => void;
}

export const RoomMutualGroupsView: React.FC<RoomMutualGroupsViewProps> = ({
  mutualGroups,
  variant,
  onSelectRoom,
  onClose,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  return (
    <div className="p-3.5 space-y-2">
      {mutualGroups.length === 0 ? (
        <div className="py-12 text-center text-slate-500 space-y-1.5">
          <Users className="w-8 h-8 mx-auto text-slate-700" />
          <p className="text-xs font-medium text-slate-400">
            {pick('Chưa có nhóm chung nào.', 'No mutual groups yet.', '暂无共同群聊。')}
          </p>
        </div>
      ) : (
        mutualGroups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              onSelectRoom?.(g.id);
              if (variant === 'modal') onClose();
            }}
            className="w-full p-2.5 rounded-lg hover:bg-slate-900/80 transition-colors flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-xs shrink-0 border border-white/10 overflow-hidden"
              style={{ backgroundColor: g.avatarColor || '#10b981' }}
            >
              {g.avatar ? (
                <img src={g.avatar} alt={g.name} className="w-full h-full object-cover" />
              ) : (
                <span>{(g.name || 'G').charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{g.name}</p>
              <p className="text-[11px] text-slate-400 truncate tabular-nums">
                {g.members?.length || g.membersCount || 1}{' '}
                {pick('thành viên', 'members', '位成员')}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          </button>
        ))
      )}
    </div>
  );
};
