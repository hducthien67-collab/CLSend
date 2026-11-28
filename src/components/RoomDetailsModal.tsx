import React, { useState, useEffect, useRef, useMemo } from 'react';
import { db } from '../firebase/config';
import { doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { ChatRoom, ChatMessage, RoomMember } from './types';
import { ViewportModalPortal } from './ViewportModalPortal';
import {
  X,
  Users,
  Image as ImageIcon,
  Crown,
  LogOut,
  Trash2,
  Edit3,
  Camera,
  Download,
  AlertTriangle,
  Check,
  Copy,
  ShieldCheck,
  Send,
  Lock,
  Globe,
  Eye,
  EyeOff,
  Zap,
  Shield,
  ShieldAlert,
  Film,
  Play,
  Megaphone,
  Bell,
  BellOff,
  Pin,
  UserPlus,
  Clock,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Link2,
  ExternalLink,
  Search,
  MessageCircle,
  Plus,
  CheckSquare,
  Square,
  FileText,
  User as UserIcon,
  Languages,
} from 'lucide-react';
import { AVATAR_COLORS } from '../utils/device';
import { isDevUser } from '../utils/devModeration';
import { ZoomableImageViewerModal } from './ZoomableImageViewerModal';
import { ResetServerModal } from './ResetServerModal';
import { ChatMediaImage } from './ChatMediaImage';
import { FileDocIcon } from './FileDocIcon';
import { cleanFirestoreObject } from '../utils/firestoreClean';
import { useLanguage, pickLang, getLocaleTag, normalizeLanguageCode } from '../context/LanguageContext';
import { downloadFileSafely } from '../utils/fileDownload';
import { formatFileSize } from '../utils/fileUpload';
import {
  extractRoomMediaFromMessages,
  openMediaInLargeViewer,
  resolveMediaTimeMs,
} from '../utils/mediaViewerSession';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  getAnnouncementRoomTitle,
  getAnnouncementRoomDesc,
} from '../utils/announcements';
import {
  useChatUserPreferences,
  resolveDirectPeer,
  extractRoomFilesFromMessages,
  extractRoomLinksFromMessages,
  DirectPeerInput,
} from '../utils/chatPreferences';

type DetailsSubView =
  | 'overview'
  | 'media'
  | 'files'
  | 'links'
  | 'members'
  | 'reminders'
  | 'mutual_groups'
  | 'edit_group'
  | 'translate';

interface RoomDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: ChatRoom;
  allRooms?: ChatRoom[];
  currentUserUid: string;
  currentUserEmail?: string;
  currentUserName: string;
  currentDeviceName: string;
  messages: ChatMessage[];
  onRoomDeleted: () => void;
  onRoomLeft: () => void;
  variant?: 'docked' | 'modal';
  memberMetaMap?: Record<string, any>;
  memberNamesMap?: Record<string, string>;
  onSelectRoom?: (roomId: string) => void;
  onStartDirectMessage?: (peer: DirectPeerInput) => void;
  onOpenUserProfile?: (user: any) => void;
  onOpenReportModal?: () => void;
  onClearHistory?: () => void;
}

const AUTO_DELETE_OPTIONS = [
  { seconds: 0, vi: 'Không bao giờ', en: 'Never', zh: '从不' },
  { seconds: 86400, vi: '24 giờ', en: '24 hours', zh: '24 小时' },
  { seconds: 604800, vi: '7 ngày', en: '7 days', zh: '7 天' },
  { seconds: 2592000, vi: '30 ngày', en: '30 days', zh: '30 天' },
];

export const RoomDetailsModal: React.FC<RoomDetailsModalProps> = ({
  isOpen,
  onClose,
  room,
  allRooms = [],
  currentUserUid,
  currentUserEmail,
  currentUserName,
  currentDeviceName,
  messages,
  onRoomDeleted,
  onRoomLeft,
  variant = 'modal',
  memberMetaMap,
  memberNamesMap,
  onSelectRoom,
  onStartDirectMessage,
  onOpenUserProfile,
  onOpenReportModal,
  onClearHistory,
}) => {
  const { t, currentLang, messageLang, languages } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const localeTag = getLocaleTag(currentLang);

  const {
    prefs,
    toggleMuteRoom,
    togglePinRoom,
    setRoomHidden,
    clearRoomHistoryForUser,
    setDmNickname,
    addRoomReminder,
    toggleRoomReminder,
    deleteRoomReminder,
    setRoomTranslation,
  } = useChatUserPreferences(currentUserUid);

  const [subView, setSubView] = useState<DetailsSubView>('overview');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video'>('all');
  const [subSearchQuery, setSubSearchQuery] = useState('');
  const [translateSearchQuery, setTranslateSearchQuery] = useState('');

  // Collapsible overview sections (Zalo style)
  const [secMediaOpen, setSecMediaOpen] = useState(true);
  const [secFileOpen, setSecFileOpen] = useState(true);
  const [secLinkOpen, setSecLinkOpen] = useState(true);
  const [secSecurityOpen, setSecSecurityOpen] = useState(true);

  // Edit group state
  const [roomName, setRoomName] = useState(room.name);
  const [roomDesc, setRoomDesc] = useState(room.description || '');
  const [selectedColor, setSelectedColor] = useState(room.avatarColor || '#10b981');
  const [customAvatar, setCustomAvatar] = useState(room.avatar || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [avatarSaveSuccess, setAvatarSaveSuccess] = useState(false);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // DM nickname editing
  const [isEditingNickname, setIsEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');

  // Reminders state
  const [newReminderText, setNewReminderText] = useState('');
  const [newReminderDate, setNewReminderDate] = useState('');

  // Create group with peer modal (in DM mode)
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [groupWithPeerName, setGroupWithPeerName] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);

  // Dissolve / Leave / Clear / Security state
  const isDissolvingRef = useRef(false);
  const [showDissolveModal, setShowDissolveModal] = useState(false);
  const [showResetServerModal, setShowResetServerModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [finalMessage, setFinalMessage] = useState(() =>
    pickLang(
      currentLang,
      'Cảm ơn mọi người đã cùng tham gia nhóm. Chúc các bạn luôn may mắn và thành công!',
      'Thank you everyone for joining the group. Wishing you all luck and success!',
      '感谢大家一起加入群组，祝大家一切顺利！'
    )
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [viewingZoomImage, setViewingZoomImage] = useState<{ url: string; name?: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isUpdatingSecurity, setIsUpdatingSecurity] = useState(false);

  // Reset transient state on room change
  useEffect(() => {
    setSubView('overview');
    setSubSearchQuery('');
    setTranslateSearchQuery('');
    setIsEditingNickname(false);
    setShowCreateGroupModal(false);
    setShowClearConfirm(false);
    setShowDissolveModal(false);
    setShowLeaveConfirm(false);
  }, [room.id]);

  // Sync edit form fields whenever room or isOpen changes
  useEffect(() => {
    if (isOpen) {
      setRoomName(room.name || '');
      setRoomDesc(room.description || '');
      setSelectedColor(room.avatarColor || '#10b981');
      setCustomAvatar(room.avatar || '');
      setSaveSuccess(false);
      setAvatarSaveSuccess(false);
    }
  }, [isOpen, room.id, room.name, room.description, room.avatarColor, room.avatar]);

  const showRoomError = (msg: string) => {
    setActionError(msg);
    setTimeout(() => setActionError(null), 5000);
  };

  const isOfficial = room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID;
  const isDirect = Boolean(room.isDirect);
  const isOwner = Boolean(
    currentUserUid &&
      ((room.ownerId && room.ownerId === currentUserUid) ||
        (room.createdBy && room.createdBy === currentUserUid) ||
        (room.members || []).some((m) => m.uid === currentUserUid && m.role === 'owner'))
  );
  const isDev = isDevUser(currentUserEmail);
  const canEditRoom = (isOwner || isDev) && !isOfficial && !isDirect;
  const canControlSecurity = isDirect || isOwner || isDev;
  const hasUnsavedChanges =
    canEditRoom &&
    (roomName !== (room.name || '') ||
      roomDesc !== (room.description || '') ||
      selectedColor !== (room.avatarColor || '#10b981') ||
      customAvatar !== (room.avatar || ''));

  const dmPeer = useMemo(
    () =>
      isDirect
        ? resolveDirectPeer(room, currentUserUid, memberMetaMap, memberNamesMap, prefs.dmNicknames)
        : null,
    [isDirect, room, currentUserUid, memberMetaMap, memberNamesMap, prefs.dmNicknames]
  );

  // Compute shared groups between currentUser and DM peer
  const mutualGroups = useMemo(() => {
    if (!isDirect || !dmPeer?.uid) return [];
    return allRooms.filter((r) => {
      if (r.isDirect || r.id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return false;
      const members = r.members || [];
      const hasMe =
        r.isPrivate === false ||
        r.ownerId === currentUserUid ||
        r.createdBy === currentUserUid ||
        members.some((m) => m.uid === currentUserUid);
      const hasPeer =
        r.isPrivate === false ||
        r.ownerId === dmPeer.uid ||
        r.createdBy === dmPeer.uid ||
        members.some((m) => m.uid === dmPeer.uid);
      return hasMe && hasPeer;
    });
  }, [isDirect, dmPeer?.uid, allRooms, currentUserUid]);

  // Extract media, files, and links from messages
  const { images: allImages, videos: allVideos, unifiedMedia: roomUnifiedMedia } = useMemo(() => {
    return extractRoomMediaFromMessages(messages, {
      roomId: room.id,
      currentUserUid,
      currentUserName,
      memberNamesMap,
      memberMetaMap,
    });
  }, [messages, room.id, currentUserUid, currentUserName, memberNamesMap, memberMetaMap]);

  const combinedMediaPreview = useMemo(() => {
    const items: Array<{
      kind: 'image' | 'video';
      id: string;
      url: string;
      backupSrc?: string;
      downloadUrl?: string;
      poster?: string | null;
      name: string;
      isGif?: boolean;
      size?: number;
      sender: string;
      senderAvatar?: string | null;
      time: string;
      timeMs: number;
    }> = [];
    allImages.forEach((img) => {
      items.push({
        kind: 'image',
        id: img.id,
        url: img.url,
        backupSrc: img.backupSrc,
        downloadUrl: img.downloadUrl,
        name: img.name,
        isGif: img.isGif,
        size: img.size,
        sender: img.sender,
        senderAvatar: img.senderAvatar,
        time: img.time,
        timeMs: resolveMediaTimeMs({ time: img.time }),
      });
    });
    allVideos.forEach((vid) => {
      items.push({
        kind: 'video',
        id: vid.id,
        url: vid.url,
        downloadUrl: vid.downloadUrl,
        poster: vid.poster,
        name: vid.name,
        size: vid.size,
        sender: vid.sender,
        senderAvatar: vid.senderAvatar,
        time: vid.time,
        timeMs: resolveMediaTimeMs({ time: vid.time }),
      });
    });
    items.sort((a, b) => b.timeMs - a.timeMs);
    return items;
  }, [allImages, allVideos]);

  const allFiles = useMemo(
    () =>
      extractRoomFilesFromMessages(messages, {
        currentUserUid,
        currentUserName,
        memberNamesMap,
        memberMetaMap,
      }),
    [messages, currentUserUid, currentUserName, memberNamesMap, memberMetaMap]
  );

  const allLinks = useMemo(
    () =>
      extractRoomLinksFromMessages(messages, {
        currentUserUid,
        currentUserName,
        memberNamesMap,
        memberMetaMap,
      }),
    [messages, currentUserUid, currentUserName, memberNamesMap, memberMetaMap]
  );

  const membersList: RoomMember[] = useMemo(() => {
    const list = [...(room.members || [])];
    list.sort((a, b) => {
      if (a.role === 'owner' && b.role !== 'owner') return -1;
      if (b.role === 'owner' && a.role !== 'owner') return 1;
      return new Date(a.joinedAt || 0).getTime() - new Date(b.joinedAt || 0).getTime();
    });
    return list;
  }, [room.members]);

  if (!isOpen) return null;

  const isMuted = prefs.mutedRoomIds.includes(room.id);
  const isPinned = prefs.pinnedRoomIds.includes(room.id);
  const isHidden = prefs.hiddenRoomIds.includes(room.id);
  const roomReminders = prefs.remindersByRoom[room.id] || [];
  const activeRemindersCount = roomReminders.filter((r) => !r.done).length;

  const formatShortDate = (iso?: string, fallbackMs?: number) => {
    const ms = iso ? new Date(iso).getTime() : fallbackMs || 0;
    if (!ms || Number.isNaN(ms)) return '';
    return new Date(ms).toLocaleDateString(localeTag, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatDayMonth = (iso?: string, fallbackMs?: number) => {
    const ms = iso ? new Date(iso).getTime() : fallbackMs || 0;
    if (!ms || Number.isNaN(ms)) return '';
    return new Date(ms).toLocaleDateString(localeTag, {
      day: '2-digit',
      month: '2-digit',
    });
  };

  // Compress group avatar cleanly (<100KB)
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const raw = ev.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = 400;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => resolve(raw);
        img.src = raw;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditRoom) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showRoomError(
        pick(
          'Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP, GIF).',
          'Please select a valid image file (PNG, JPG, WEBP, GIF).',
          '请选择有效的图片文件 (PNG, JPG, WEBP, GIF)。'
        )
      );
      return;
    }
    try {
      const compressedDataUrl = await compressImage(file);
      setCustomAvatar(compressedDataUrl);
      setAvatarSaveSuccess(true);
      setTimeout(() => setAvatarSaveSuccess(false), 2500);
    } catch {
      showRoomError(
        pick(
          'Có lỗi khi xử lý ảnh đại diện nhóm.',
          'Error processing group avatar image.',
          '处理群组头像时出错。'
        )
      );
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || !canEditRoom) return;
    setIsSaving(true);
    try {
      await setDoc(
        doc(db, 'rooms', room.id),
        {
          name: roomName.trim(),
          description: roomDesc.trim(),
          avatar: customAvatar,
          avatarColor: selectedColor,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch {
      showRoomError(
        pick(
          'Có lỗi xảy ra khi cập nhật thông tin phòng.',
          'An error occurred while updating room info.',
          '更新房间信息时出错。'
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateAutoDelete = async (seconds: number) => {
    if (!canControlSecurity || isOfficial) return;
    setIsUpdatingSecurity(true);
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        autoDeleteSeconds: seconds > 0 ? seconds : null,
      });
    } catch {
      showRoomError(
        pick(
          'Không thể cập nhật thiết lập tin nhắn tự xóa.',
          'Could not update auto-delete timer.',
          '无法更新自动删除设置。'
        )
      );
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleToggleBlockShare = async () => {
    if (!canControlSecurity || isOfficial) return;
    setIsUpdatingSecurity(true);
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        blockExternalShare: !room.blockExternalShare,
      });
    } catch {
      showRoomError(
        pick(
          'Không thể cập nhật thiết lập bảo vệ nội dung.',
          'Could not update content protection setting.',
          '无法更新内容保护设置。'
        )
      );
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleCreateGroupWithPeer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmPeer?.uid || !groupWithPeerName.trim() || !currentUserUid) return;
    setIsCreatingGroup(true);
    try {
      const newRoomId = `room-${Date.now()}`;
      const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const nowIso = new Date().toISOString();
      const isCreatorDev = isDevUser(currentUserEmail);

      const creatorMember: RoomMember = {
        uid: currentUserUid,
        displayName: currentUserName,
        deviceName: currentDeviceName,
        avatarColor: '#10b981',
        role: 'owner',
        joinedAt: nowIso,
        email: currentUserEmail || '',
        isDev: isCreatorDev,
      };
      const peerMember: RoomMember = {
        uid: dmPeer.uid,
        displayName: dmPeer.originalName || dmPeer.displayName,
        deviceName: dmPeer.deviceName || 'Web',
        avatarColor: dmPeer.avatarColor || '#3b82f6',
        ...(dmPeer.avatarUrl ? { customAvatarUrl: dmPeer.avatarUrl } : {}),
        role: 'member',
        joinedAt: nowIso,
        email: dmPeer.email || '',
        isDev: dmPeer.isDev,
        isWebAdmin: dmPeer.isWebAdmin,
      };

      const payload: ChatRoom = {
        id: newRoomId,
        name: groupWithPeerName.trim(),
        code: randomCode,
        isPrivate: true,
        isDirect: false,
        createdBy: currentUserUid,
        createdByName: currentUserName,
        ownerId: currentUserUid,
        ownerName: currentUserName,
        avatar: '',
        avatarColor: '#10b981',
        createdAt: nowIso,
        description: pick(
          'Nhóm trò chuyện mới (Mã: {code})',
          'New group chat (Code: {code})',
          '新建群聊（代码：{code}）'
        ).replace('{code}', randomCode),
        members: [creatorMember, peerMember],
        membersCount: 2,
      };

      await setDoc(doc(db, 'rooms', newRoomId), payload);
      setShowCreateGroupModal(false);
      setGroupWithPeerName('');
      onSelectRoom?.(newRoomId);
    } catch {
      showRoomError(
        pick(
          'Không thể tạo nhóm trò chuyện mới.',
          'Failed to create group chat.',
          '无法创建群聊。'
        )
      );
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const executeLeaveRoom = async () => {
    try {
      const updatedMembers = (room.members || []).filter((m) => m.uid !== currentUserUid);
      await updateDoc(doc(db, 'rooms', room.id), {
        members: updatedMembers,
      });
      setShowLeaveConfirm(false);
      onRoomLeft();
      onClose();
    } catch {
      setShowLeaveConfirm(false);
      showRoomError(
        pick(
          'Không thể rời phòng vào lúc này.',
          'Unable to leave room at this time.',
          '暂时无法退出房间。'
        )
      );
    }
  };

  const handleDissolveRoom = async () => {
    if (!isOwner || isDissolvingRef.current) return;
    isDissolvingRef.current = true;
    setIsDeleting(true);

    try {
      const nowIso = new Date().toISOString();
      const messageText =
        finalMessage.trim() ||
        pick(
          'Phòng chat đã được Trưởng phòng giải tán.',
          'The chat room was dissolved by the Room Owner.',
          '聊天室已被房主解散。'
        );

      const seenUids = new Set<string>();
      const recipients = membersList.filter((member) => {
        if (!member.uid || member.uid === currentUserUid) return false;
        if (seenUids.has(member.uid)) return false;
        seenUids.add(member.uid);
        return true;
      });

      await Promise.all(
        recipients.map(async (member) => {
          try {
            const notifId = `dissolve_${room.id}_${member.uid}`;
            await setDoc(
              doc(db, 'transfers', notifId),
              cleanFirestoreObject({
                id: notifId,
                senderId: currentUserUid,
                senderName: `[${pick('Trưởng phòng', 'Owner', '房主')}] ${currentUserName}`,
                senderDevice: currentDeviceName,
                receiverId: member.uid,
                receiverName: member.displayName || pick('Thành viên', 'Member', '成员'),
                textContent: pick(
                  '📢 [THÔNG BÁO GIẢI TÁN PHÒNG: "{room}"]\n\n"{msg}"\n\n— Trưởng phòng {owner} đã chính thức giải tán phòng chat vào lúc {time} ngày {date}.',
                  '📢 [ROOM DISSOLVED NOTICE: "{room}"]\n\n"{msg}"\n\n— Room Owner {owner} officially dissolved the chat room at {time} on {date}.',
                  '📢 [房间解散通知：“{room}”]\n\n“{msg}”\n\n— 房主 {owner} 已于 {date} {time} 正式解散该聊天室。'
                )
                  .replace('{room}', room.name)
                  .replace('{msg}', messageText)
                  .replace('{owner}', currentUserName)
                  .replace('{time}', new Date().toLocaleTimeString(localeTag))
                  .replace('{date}', new Date().toLocaleDateString(localeTag)),
                status: 'completed',
                createdAt: nowIso,
              }),
              { merge: true }
            );
          } catch {
            // ignore individual notify failure
          }
        })
      );

      await deleteDoc(doc(db, 'rooms', room.id));
      setShowDissolveModal(false);
      onRoomDeleted();
      onClose();
    } catch {
      showRoomError(
        pick(
          'Không thể giải tán phòng vào lúc này.',
          'Unable to dissolve room at this time.',
          '暂时无法解散房间。'
        )
      );
    } finally {
      isDissolvingRef.current = false;
      setIsDeleting(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const openMediaItemInViewer = (item: (typeof combinedMediaPreview)[number]) => {
    if (variant === 'modal') onClose();
    openMediaInLargeViewer({
      source: 'chat',
      roomId: room.id,
      roomMedia: roomUnifiedMedia,
      activeItem: {
        id: item.id,
        name: item.name,
        title: item.name,
        src: item.url,
        downloadUrl: item.downloadUrl,
        thumbnail: item.kind === 'video' ? item.poster || null : item.url,
        size: item.size,
        type: item.kind,
        mimeType: item.kind === 'video' ? 'video/mp4' : item.isGif ? 'image/gif' : 'image/jpeg',
        isGif: item.isGif,
        senderName: item.sender,
        senderAvatar: item.senderAvatar || null,
        createdAt: item.time,
        roomId: room.id,
      },
    });
  };

  const displayTitle = isDirect
    ? dmPeer?.displayName || room.name
    : isOfficial
    ? getAnnouncementRoomTitle(currentLang)
    : roomName || room.name;

  const roomTranslation = prefs.roomTranslationByRoom?.[room.id];
  const isRoomTranslationEnabled = Boolean(roomTranslation?.enabled);
  const effectiveRoomTranslationLang = normalizeLanguageCode(roomTranslation?.targetLang || messageLang);
  const activeRoomTranslationLangObj = useMemo(
    () => languages.find((l) => l.code === effectiveRoomTranslationLang) || languages[0],
    [languages, effectiveRoomTranslationLang]
  );
  const defaultMessageLangObj = useMemo(
    () => languages.find((l) => l.code === messageLang) || languages[0],
    [languages, messageLang]
  );

  const subViewTitle = (() => {
    switch (subView) {
      case 'media':
        return pick('Ảnh / Video', 'Photos & Videos', '图片与视频');
      case 'files':
        return pick('Tệp đã chia sẻ', 'Shared Files', '共享文件');
      case 'links':
        return pick('Liên kết đã gửi', 'Shared Links', '共享链接');
      case 'members':
        return pick('Thành viên nhóm', 'Group Members', '群成员');
      case 'reminders':
        return pick('Danh sách nhắc hẹn', 'Reminders', '提醒列表');
      case 'mutual_groups':
        return pick('Nhóm chung', 'Mutual Groups', '共同群聊');
      case 'edit_group':
        return pick('Tùy chỉnh nhóm', 'Group Settings', '群设置');
      case 'translate':
        return pick('Dịch tin nhắn', 'Translate messages', '消息翻译');
      default:
        return isDirect
          ? pick('Thông tin hội thoại', 'Conversation Info', '会话信息')
          : isOfficial
          ? pick('Thông tin kênh', 'Channel Info', '频道信息')
          : pick('Thông tin nhóm', 'Group Info', '群聊信息');
    }
  })();

  const currentAutoDeleteSeconds = Number(room.autoDeleteSeconds || 0);
  const currentAutoDeleteLabel =
    AUTO_DELETE_OPTIONS.find((o) => o.seconds === currentAutoDeleteSeconds) ||
    AUTO_DELETE_OPTIONS[0];

  const panelBody = (
    <div className="flex flex-col h-full w-full bg-slate-950/90 md:bg-slate-950/75 text-slate-100 overflow-hidden select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarUpload}
        className="hidden"
      />

      {/* Aligned 54px Top Header */}
      <div className="h-[54px] px-3.5 border-b border-slate-800/90 bg-slate-950/85 flex items-center justify-between gap-2 shrink-0">
        {subView !== 'overview' ? (
          <button
            type="button"
            onClick={() => {
              setSubView('overview');
              setSubSearchQuery('');
            }}
            className="w-8 h-8 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            title={pick('Quay lại', 'Back', '返回')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-8 shrink-0" />
        )}

        <h3 className="text-[13.5px] font-bold text-white truncate text-center flex-1">
          {subViewTitle}
        </h3>

        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          title={pick('Đóng bảng thông tin', 'Close info panel', '关闭信息栏')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Inline error notice */}
      {actionError && (
        <div className="px-3 py-2 bg-rose-500/15 border-b border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2 shrink-0">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="text-rose-300 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {subView === 'overview' && (
          <div>
            {/* 1. Centered Hero & Quick Action Buttons (Zalo Desktop Layout) */}
            <div className="px-4 pt-5 pb-4 border-b border-slate-800/80 flex flex-col items-center text-center">
              {/* Avatar */}
              <div className="relative mb-2.5">
                <div
                  className={`w-14 h-14 ${
                    isDirect ? 'rounded-full' : 'rounded-2xl'
                  } flex items-center justify-center text-white font-bold text-lg shadow-md border border-white/10 overflow-hidden relative group ${
                    canEditRoom || customAvatar || dmPeer?.avatarUrl ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  style={{
                    backgroundColor: isOfficial
                      ? '#059669'
                      : isDirect
                      ? dmPeer?.avatarColor || '#10b981'
                      : selectedColor,
                  }}
                  onClick={() => {
                    if (isDirect && dmPeer) {
                      onOpenUserProfile?.({
                        uid: dmPeer.uid,
                        displayName: dmPeer.originalName || dmPeer.displayName,
                        email: dmPeer.email,
                        avatarUrl: dmPeer.avatarUrl,
                        avatarColor: dmPeer.avatarColor,
                        isOnline: dmPeer.isOnline,
                        deviceName: dmPeer.deviceName,
                        deviceType: dmPeer.deviceType,
                        bannerUrl: dmPeer.bannerUrl,
                        customBio: dmPeer.customBio,
                        customBadgeText: dmPeer.customBadgeText,
                        equippedBadgeId: dmPeer.equippedBadgeId,
                        createdAt: dmPeer.createdAt,
                        isDev: dmPeer.isDev,
                        isWebAdmin: dmPeer.isWebAdmin,
                      });
                    } else if (canEditRoom) {
                      setSubView('edit_group');
                    } else if (customAvatar) {
                      setViewingZoomImage({ url: customAvatar, name: displayTitle });
                    }
                  }}
                >
                  {isDirect ? (
                    dmPeer?.avatarUrl ? (
                      <img
                        src={dmPeer.avatarUrl}
                        alt={displayTitle}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span>{displayTitle.charAt(0).toUpperCase()}</span>
                    )
                  ) : isOfficial ? (
                    <img
                      src={DEFAULT_ANNOUNCEMENT_ROOM_AVATAR}
                      alt={displayTitle}
                      className="w-full h-full object-cover"
                    />
                  ) : customAvatar ? (
                    <img src={customAvatar} alt={displayTitle} className="w-full h-full object-cover" />
                  ) : (
                    <span>{displayTitle.charAt(0).toUpperCase()}</span>
                  )}

                  {canEditRoom && (
                    <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Camera className="w-4 h-4 text-white" />
                    </div>
                  )}
                </div>

                {isDirect && dmPeer && (
                  <span
                    className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full ring-2 ring-slate-950 ${
                      dmPeer.isOnline ? 'bg-emerald-500' : 'bg-slate-500'
                    }`}
                  />
                )}
              </div>

              {/* Name + inline Edit button */}
              {isDirect && isEditingNickname ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (dmPeer?.uid) setDmNickname(dmPeer.uid, nicknameDraft);
                    setIsEditingNickname(false);
                  }}
                  className="flex items-center gap-1.5 w-full max-w-[240px] mb-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    placeholder={dmPeer?.originalName || pick('Tên gợi nhớ...', 'Nickname...', '备注名称...')}
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-slate-900 border border-emerald-500/60 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shrink-0"
                    title={pick('Lưu tên gợi nhớ', 'Save nickname', '保存备注')}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingNickname(false)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-center gap-1.5 max-w-full">
                  <h4 className="text-[15px] font-bold text-white truncate max-w-[230px]">
                    {displayTitle}
                  </h4>
                  {isDirect && dmPeer?.uid && (
                    <button
                      type="button"
                      onClick={() => {
                        setNicknameDraft(prefs.dmNicknames[dmPeer.uid] || dmPeer.originalName || '');
                        setIsEditingNickname(true);
                      }}
                      className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                      title={pick('Đặt tên gợi nhớ', 'Set nickname', '设置备注名')}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canEditRoom && (
                    <button
                      type="button"
                      onClick={() => setSubView('edit_group')}
                      className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                      title={pick('Chỉnh sửa thông tin nhóm', 'Edit group info', '编辑群信息')}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Quiet unboxed 1-line metadata */}
              <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
                {isDirect && dmPeer ? (
                  <>
                    <span className={dmPeer.isOnline ? 'text-emerald-400' : 'text-slate-400'}>
                      {dmPeer.isOnline
                        ? pick('Đang hoạt động', 'Online', '当前在线')
                        : pick('Ngoại tuyến', 'Offline', '离线')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{pick('Tin nhắn riêng', 'Direct Message', '私聊')}</span>
                  </>
                ) : isOfficial ? (
                  <>
                    <Megaphone className="w-3 h-3 text-emerald-400" />
                    <span>{pick('Kênh thông báo chính thức', 'Official Announcements', '官方公告频道')}</span>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      title={pick('Sao chép mã phòng', 'Copy room ID', '复制房间代码')}
                    >
                      <span>ID: {room.code}</span>
                      {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3 text-slate-500" />}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {membersList.length} {pick('thành viên', membersList.length > 1 ? 'members' : 'member', '位成员')}
                    </span>
                  </>
                )}
              </div>

              {/* 3 Quick Action Buttons (Zalo Desktop Style) */}
              <div className="mt-4 grid grid-cols-3 gap-2 w-full max-w-[270px]">
                {/* Action 1: Mute / Unmute */}
                <button
                  type="button"
                  onClick={() => toggleMuteRoom(room.id)}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                      isMuted
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                        : 'bg-slate-800/80 border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white'
                    }`}
                  >
                    {isMuted ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  </div>
                  <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                    {isMuted
                      ? pick('Bật thông báo', 'Unmute', '开启通知')
                      : pick('Tắt thông báo', 'Mute', '消息免打扰')}
                  </span>
                </button>

                {/* Action 2: Pin Conversation */}
                <button
                  type="button"
                  onClick={() => togglePinRoom(room.id)}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                      isPinned
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                        : 'bg-slate-800/80 border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                    {isPinned
                      ? pick('Bỏ ghim', 'Unpin', '取消置顶')
                      : pick('Ghim hội thoại', 'Pin chat', '置顶会话')}
                  </span>
                </button>

                {/* Action 3: Context-aware (Create Group for DM / Edit Group / Copy ID) */}
                {isDirect ? (
                  <button
                    type="button"
                    onClick={() => {
                      setGroupWithPeerName(
                        pick(
                          `Nhóm ${currentUserName} & ${dmPeer?.displayName || ''}`.trim(),
                          `${currentUserName} & ${dmPeer?.displayName || ''} Group`,
                          `${currentUserName} 与 ${dmPeer?.displayName || ''} 的群`
                        )
                      );
                      setShowCreateGroupModal(true);
                    }}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-800/80 border border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                      {pick('Tạo nhóm trò chuyện', 'Create group', '发起群聊')}
                    </span>
                  </button>
                ) : canEditRoom ? (
                  <button
                    type="button"
                    onClick={() => setSubView('edit_group')}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-800/80 border border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                      <Edit3 className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                      {pick('Quản lý nhóm', 'Manage group', '管理群聊')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer"
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                        copiedCode
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : 'bg-slate-800/80 border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white'
                      }`}
                    >
                      {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </div>
                    <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                      {copiedCode
                        ? pick('Đã chép ID', 'Copied ID', '已复制 ID')
                        : pick('Sao chép ID', 'Copy ID', '复制 ID')}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* 2. Quick Utility Rows (Reminders, Mutual Groups / Members) */}
            <div className="py-1 border-b border-slate-800/80">
              {/* Danh sách nhắc hẹn */}
              <button
                type="button"
                onClick={() => setSubView('reminders')}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-[13px] font-medium text-slate-200 truncate">
                    {pick('Danh sách nhắc hẹn', 'Reminders', '提醒列表')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {activeRemindersCount > 0 && (
                    <span className="text-xs font-mono tabular-nums text-emerald-400">
                      {activeRemindersCount}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>

              {/* Dịch tin nhắn (chỉ dịch khi người dùng bật công tắc này) */}
              <button
                id="room-info-translate-btn"
                type="button"
                onClick={() => {
                  setTranslateSearchQuery('');
                  setSubView('translate');
                }}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Languages className={`w-4 h-4 shrink-0 ${isRoomTranslationEnabled ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span className="text-[13px] font-medium text-slate-200 truncate">
                    {pick('Dịch tin nhắn', 'Translate messages', '消息翻译')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[11px] font-medium ${isRoomTranslationEnabled ? 'text-emerald-400' : 'text-slate-500'}`}>
                    {isRoomTranslationEnabled
                      ? `${activeRoomTranslationLangObj.flag} ${activeRoomTranslationLangObj.name}`
                      : pick('Tắt', 'Off', '关闭')}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>

              {isDirect && dmPeer ? (
                <>
                  {/* Mutual Groups */}
                  <button
                    type="button"
                    onClick={() => setSubView('mutual_groups')}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Users className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-[13px] font-medium text-slate-200 truncate tabular-nums">
                        {pick(
                          '{count} nhóm chung',
                          '{count} mutual group(s)',
                          '{count} 个共同群聊'
                        ).replace('{count}', String(mutualGroups.length))}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  {/* View Full User Profile */}
                  {onOpenUserProfile && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUserProfile({
                          uid: dmPeer.uid,
                          displayName: dmPeer.originalName || dmPeer.displayName,
                          email: dmPeer.email,
                          avatarUrl: dmPeer.avatarUrl,
                          avatarColor: dmPeer.avatarColor,
                          isOnline: dmPeer.isOnline,
                          deviceName: dmPeer.deviceName,
                          deviceType: dmPeer.deviceType,
                          bannerUrl: dmPeer.bannerUrl,
                          customBio: dmPeer.customBio,
                          customBadgeText: dmPeer.customBadgeText,
                          equippedBadgeId: dmPeer.equippedBadgeId,
                          createdAt: dmPeer.createdAt,
                          isDev: dmPeer.isDev,
                          isWebAdmin: dmPeer.isWebAdmin,
                        })
                      }
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserIcon className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="text-[13px] font-medium text-slate-200 truncate">
                          {pick('Xem hồ sơ thành viên', 'View user profile', '查看成员资料')}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  )}
                </>
              ) : (
                <>
                  {/* Group Members List */}
                  <button
                    type="button"
                    onClick={() => setSubView('members')}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Users className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-[13px] font-medium text-slate-200 truncate tabular-nums">
                        {pick(
                          'Thành viên ({count})',
                          'Members ({count})',
                          '群成员 ({count})'
                        ).replace('{count}', String(membersList.length))}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  {isOfficial && isDev && (
                    <button
                      type="button"
                      onClick={() => setShowResetServerModal(true)}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-amber-500/10 transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-[13px] font-medium text-amber-300 truncate">
                          {pick('Reset Máy Chủ (DEV)', 'Reset Server (DEV)', '重置服务器 (DEV)')}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-amber-400/70 shrink-0" />
                    </button>
                  )}
                </>
              )}
            </div>

            {/* 3. Ảnh / Video Section */}
            <div className="border-b border-slate-800/80">
              <button
                type="button"
                onClick={() => setSecMediaOpen((p) => !p)}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
              >
                <span className="text-[13px] font-bold text-white flex items-center gap-2">
                  <span>{pick('Ảnh/Video', 'Photos/Videos', '图片/视频')}</span>
                  <span className="text-[11px] font-mono tabular-nums font-normal text-slate-400">
                    {combinedMediaPreview.length}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    secMediaOpen ? '' : '-rotate-90'
                  }`}
                />
              </button>

              {secMediaOpen && (
                <div className="px-4 pb-3.5 space-y-2.5">
                  {combinedMediaPreview.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      {pick(
                        'Chưa có ảnh hoặc video được chia sẻ.',
                        'No photos or videos shared yet.',
                        '暂无分享的图片或视频。'
                      )}
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-1.5">
                        {combinedMediaPreview.slice(0, 8).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openMediaItemInViewer(item)}
                            className="relative aspect-square rounded-lg overflow-hidden bg-slate-900 border border-slate-800 group cursor-pointer"
                            title={item.name}
                          >
                            {item.kind === 'image' ? (
                              <ChatMediaImage
                                src={item.url}
                                backupSrc={item.backupSrc}
                                alt={item.name}
                                isGif={item.isGif}
                                minHeightClass="h-full min-h-0"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                              />
                            ) : (
                              <>
                                {item.poster ? (
                                  <img
                                    src={item.poster}
                                    alt={item.name}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-500">
                                    <Film className="w-4 h-4 text-emerald-400/70" />
                                  </div>
                                )}
                                <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                                  <div className="w-6 h-6 rounded-full bg-black/65 border border-white/30 flex items-center justify-center">
                                    <Play className="w-3 h-3 fill-white text-white translate-x-0.5" />
                                  </div>
                                </div>
                              </>
                            )}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMediaFilter('all');
                          setSubView('media');
                        }}
                        className="w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {pick('Xem tất cả', 'View all', '查看全部')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 4. File Section */}
            <div className="border-b border-slate-800/80">
              <button
                type="button"
                onClick={() => setSecFileOpen((p) => !p)}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
              >
                <span className="text-[13px] font-bold text-white flex items-center gap-2">
                  <span>{pick('File', 'Files', '文件')}</span>
                  <span className="text-[11px] font-mono tabular-nums font-normal text-slate-400">
                    {allFiles.length}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    secFileOpen ? '' : '-rotate-90'
                  }`}
                />
              </button>

              {secFileOpen && (
                <div className="px-4 pb-3.5 space-y-2.5">
                  {allFiles.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      {pick('Chưa có tệp nào được chia sẻ.', 'No files shared yet.', '暂无共享文件。')}
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {allFiles.slice(0, 3).map((file) => (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => downloadFileSafely(file.downloadUrl || file.url, file.name)}
                            className="w-full flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-900/80 transition-colors text-left group cursor-pointer"
                            title={file.name}
                          >
                            <div className="shrink-0">
                              <FileDocIcon fileName={file.name} mimeType={file.type} size="sm" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-100 truncate group-hover:text-emerald-300 transition-colors">
                                {file.name}
                              </p>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                <span className="flex items-center gap-1">
                                  <span>{file.size ? formatFileSize(file.size) : '—'}</span>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                </span>
                                <span className="shrink-0">{formatShortDate(file.time, file.timeMs)}</span>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSubSearchQuery('');
                          setSubView('files');
                        }}
                        className="w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {pick('Xem tất cả', 'View all', '查看全部')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 5. Link Section */}
            <div className="border-b border-slate-800/80">
              <button
                type="button"
                onClick={() => setSecLinkOpen((p) => !p)}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
              >
                <span className="text-[13px] font-bold text-white flex items-center gap-2">
                  <span>{pick('Link', 'Links', '链接')}</span>
                  <span className="text-[11px] font-mono tabular-nums font-normal text-slate-400">
                    {allLinks.length}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    secLinkOpen ? '' : '-rotate-90'
                  }`}
                />
              </button>

              {secLinkOpen && (
                <div className="px-4 pb-3.5 space-y-2.5">
                  {allLinks.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      {pick('Chưa có liên kết nào được chia sẻ.', 'No links shared yet.', '暂无共享链接。')}
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {allLinks.slice(0, 3).map((lnk) => (
                          <a
                            key={lnk.id}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-900/80 transition-colors group"
                            title={lnk.url}
                          >
                            <div className="w-9 h-9 rounded-lg bg-slate-800/90 border border-slate-700/70 flex items-center justify-center shrink-0 text-slate-300 group-hover:text-emerald-400">
                              <Link2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-100 truncate group-hover:text-white">
                                {lnk.title}
                              </p>
                              <div className="flex items-center justify-between gap-2 text-[11px] mt-0.5 tabular-nums">
                                <span className="text-sky-400 truncate">{lnk.domain}</span>
                                <span className="text-slate-500 shrink-0">{formatDayMonth(lnk.time, lnk.timeMs)}</span>
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                          </a>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSubSearchQuery('');
                          setSubView('links');
                        }}
                        className="w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {pick('Xem tất cả', 'View all', '查看全部')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 6. Thiết lập bảo mật (Security Settings - Zalo style) */}
            <div className="border-b border-slate-800/80">
              <button
                type="button"
                onClick={() => setSecSecurityOpen((p) => !p)}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
              >
                <span className="text-[13px] font-bold text-white">
                  {pick('Thiết lập bảo mật', 'Privacy & Security', '隐私与安全设置')}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    secSecurityOpen ? '' : '-rotate-90'
                  }`}
                />
              </button>

              {secSecurityOpen && (
                <div className="px-4 pb-3 space-y-1">
                  {/* Tin nhắn tự xóa */}
                  <div className="py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-slate-200 truncate">
                          {pick('Tin nhắn tự xóa', 'Disappearing messages', '定时自动删除消息')}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {pick(
                            currentAutoDeleteLabel.vi,
                            currentAutoDeleteLabel.en,
                            currentAutoDeleteLabel.zh
                          )}
                        </p>
                      </div>
                    </div>
                    {canControlSecurity && !isOfficial && (
                      <select
                        disabled={isUpdatingSecurity}
                        value={currentAutoDeleteSeconds}
                        onChange={(e) => handleUpdateAutoDelete(Number(e.target.value))}
                        className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer shrink-0"
                      >
                        {AUTO_DELETE_OPTIONS.map((opt) => (
                          <option key={opt.seconds} value={opt.seconds}>
                            {pick(opt.vi, opt.en, opt.zh)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Chặn chia sẻ */}
                  <div className="py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-slate-200 truncate">
                          {pick('Chặn chia sẻ', 'Protect content', '禁止外部转发')}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {room.blockExternalShare
                            ? pick('Đang bật bảo vệ nội dung', 'Content protection active', '已开启内容保护')
                            : pick('Bảo vệ nội dung trò chuyện', 'Protect conversation content', '保护聊天内容')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canControlSecurity || isOfficial || isUpdatingSecurity}
                      onClick={handleToggleBlockShare}
                      role="switch"
                      aria-checked={Boolean(room.blockExternalShare)}
                      className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 ${
                        !canControlSecurity || isOfficial ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                      } ${room.blockExternalShare ? 'bg-emerald-500' : 'bg-slate-700'}`}
                      title={pick('Bật/Tắt bảo vệ nội dung', 'Toggle content protection', '开启/关闭内容保护')}
                    >
                      <div
                        className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                          room.blockExternalShare ? 'translate-x-4.5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Ẩn trò chuyện */}
                  <div className="py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <EyeOff className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-[13px] font-medium text-slate-200 truncate">
                        {pick('Ẩn trò chuyện', 'Hide conversation', '隐藏会话')}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isOfficial}
                      onClick={() => {
                        const nextHidden = !isHidden;
                        setRoomHidden(room.id, nextHidden);
                      }}
                      role="switch"
                      aria-checked={isHidden}
                      className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 ${
                        isOfficial ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                      } ${isHidden ? 'bg-emerald-500' : 'bg-slate-700'}`}
                      title={
                        isOfficial
                          ? pick('Kênh thông báo mặc định không thể ẩn', 'Official channel cannot be hidden', '官方频道不可隐藏')
                          : pick('Ẩn hoặc hiện lại trong danh sách', 'Hide or unhide from main list', '从主列表中隐藏或取消隐藏')
                      }
                    >
                      <div
                        className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                          isHidden ? 'translate-x-4.5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 7. Bottom Safety & Destructive Actions */}
            <div className="py-1.5 pb-6">
              {!isOfficial && onOpenReportModal && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenReportModal();
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left text-slate-300 hover:text-white"
                >
                  <AlertTriangle className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-[13px] font-medium">
                    {pick('Báo xấu', 'Report', '举报')}
                  </span>
                </button>
              )}

              {!isOfficial && (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-rose-500/10 transition-colors cursor-pointer text-left text-rose-400"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span className="text-[13px] font-medium">
                    {pick('Xóa lịch sử trò chuyện', 'Clear chat history', '清空聊天记录')}
                  </span>
                </button>
              )}

              {!isOfficial && !isDirect && (
                isOwner || isDev ? (
                  <button
                    type="button"
                    onClick={() => setShowDissolveModal(true)}
                    className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-rose-500/10 transition-colors cursor-pointer text-left text-rose-400"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span className="text-[13px] font-medium">
                      {pick('Giải tán & Xóa nhóm', 'Dissolve & Delete Group', '解散并删除群组')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowLeaveConfirm(true)}
                    className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-rose-500/10 transition-colors cursor-pointer text-left text-rose-400"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span className="text-[13px] font-medium">
                      {pick('Rời khỏi nhóm', 'Leave Group', '退出群组')}
                    </span>
                  </button>
                )
              )}

              {isOfficial && (
                <div className="px-4 py-2.5 text-xs text-slate-400 flex items-start gap-2.5">
                  <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{t('chat.system_room_desc')}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUB-VIEW: MEDIA GALLERY */}
        {subView === 'media' && (
          <div className="p-3.5 space-y-3">
            <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              {(
                [
                  { id: 'all', label: `${pick('Tất cả', 'All', '全部')} (${combinedMediaPreview.length})` },
                  { id: 'image', label: `${pick('Ảnh', 'Photos', '图片')} (${allImages.length})` },
                  { id: 'video', label: `Video (${allVideos.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMediaFilter(tab.id)}
                  className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    mediaFilter === tab.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(() => {
              const filtered = combinedMediaPreview.filter((item) =>
                mediaFilter === 'all' ? true : item.kind === mediaFilter
              );
              if (filtered.length === 0) {
                return (
                  <div className="py-12 text-center text-slate-500 space-y-1.5">
                    <ImageIcon className="w-8 h-8 mx-auto text-slate-700" />
                    <p className="text-xs font-medium text-slate-400">
                      {pick('Chưa có ảnh hoặc video nào.', 'No photos or videos yet.', '暂无图片或视频。')}
                    </p>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-3 gap-1.5">
                  {filtered.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => openMediaItemInViewer(item)}
                      className="relative group rounded-lg overflow-hidden bg-slate-900 border border-slate-800 aspect-square cursor-pointer"
                      title={item.name}
                    >
                      {item.kind === 'image' ? (
                        <ChatMediaImage
                          src={item.url}
                          backupSrc={item.backupSrc}
                          alt={item.name}
                          isGif={item.isGif}
                          minHeightClass="h-full min-h-0"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                          onDownload={(e) => {
                            e.stopPropagation();
                            downloadFileSafely(item.downloadUrl || item.url, item.name);
                          }}
                        />
                      ) : (
                        <>
                          {item.poster ? (
                            <img
                              src={item.poster}
                              alt={item.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-400">
                              <Film className="w-5 h-5 text-emerald-400/70" />
                            </div>
                          )}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                            <div className="w-7 h-7 rounded-full bg-black/65 border border-white/35 flex items-center justify-center">
                              <Play className="w-3.5 h-3.5 fill-white text-white translate-x-0.5" />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        {/* SUB-VIEW: FILES */}
        {subView === 'files' && (
          <div className="p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={subSearchQuery}
                onChange={(e) => setSubSearchQuery(e.target.value)}
                placeholder={pick('Tìm kiếm tệp...', 'Search files...', '搜索文件...')}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {(() => {
              const q = subSearchQuery.trim().toLowerCase();
              const filtered = allFiles.filter(
                (f) => !q || f.name.toLowerCase().includes(q) || f.sender.toLowerCase().includes(q)
              );
              if (filtered.length === 0) {
                return (
                  <div className="py-12 text-center text-slate-500 space-y-1.5">
                    <FileText className="w-8 h-8 mx-auto text-slate-700" />
                    <p className="text-xs font-medium text-slate-400">
                      {pick('Không tìm thấy tệp nào.', 'No files found.', '未找到文件。')}
                    </p>
                  </div>
                );
              }
              return (
                <div className="space-y-1.5">
                  {filtered.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-900/80 border border-transparent hover:border-slate-800 transition-colors"
                    >
                      <div className="shrink-0">
                        <FileDocIcon fileName={file.name} mimeType={file.type} size="sm" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-100 truncate">{file.name}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                          {file.size ? formatFileSize(file.size) : '—'} · {file.sender} ·{' '}
                          {formatShortDate(file.time, file.timeMs)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadFileSafely(file.downloadUrl || file.url, file.name)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                        title={pick('Tải xuống', 'Download', '下载')}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        {/* SUB-VIEW: LINKS */}
        {subView === 'links' && (
          <div className="p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={subSearchQuery}
                onChange={(e) => setSubSearchQuery(e.target.value)}
                placeholder={pick('Tìm kiếm liên kết...', 'Search links...', '搜索链接...')}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {(() => {
              const q = subSearchQuery.trim().toLowerCase();
              const filtered = allLinks.filter(
                (l) => !q || l.url.toLowerCase().includes(q) || l.domain.toLowerCase().includes(q)
              );
              if (filtered.length === 0) {
                return (
                  <div className="py-12 text-center text-slate-500 space-y-1.5">
                    <Link2 className="w-8 h-8 mx-auto text-slate-700" />
                    <p className="text-xs font-medium text-slate-400">
                      {pick('Chưa có liên kết nào.', 'No links found.', '未找到链接。')}
                    </p>
                  </div>
                );
              }
              return (
                <div className="space-y-1.5">
                  {filtered.map((lnk) => (
                    <div
                      key={lnk.id}
                      className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-900/80 border border-transparent hover:border-slate-800 transition-colors"
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/70 flex items-center justify-center shrink-0 text-slate-300">
                        <Link2 className="w-4 h-4" />
                      </div>
                      <a
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 group"
                      >
                        <p className="text-xs font-semibold text-slate-100 truncate group-hover:text-emerald-300">
                          {lnk.title}
                        </p>
                        <p className="text-[11px] text-sky-400 truncate mt-0.5 tabular-nums">
                          {lnk.domain} · {formatDayMonth(lnk.time, lnk.timeMs)}
                        </p>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(lnk.url);
                          setCopiedLinkId(lnk.id);
                          setTimeout(() => setCopiedLinkId(null), 1500);
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                        title={pick('Sao chép liên kết', 'Copy URL', '复制链接')}
                      >
                        {copiedLinkId === lnk.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        {/* SUB-VIEW: MEMBERS (GROUP) */}
        {subView === 'members' && (
          <div className="p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={subSearchQuery}
                onChange={(e) => setSubSearchQuery(e.target.value)}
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
        )}

        {/* SUB-VIEW: MUTUAL GROUPS (DM) */}
        {subView === 'mutual_groups' && (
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
        )}

        {/* SUB-VIEW: REMINDERS */}
        {subView === 'reminders' && (
          <div className="p-3.5 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newReminderText.trim()) return;
                addRoomReminder(room.id, newReminderText, newReminderDate || undefined);
                setNewReminderText('');
                setNewReminderDate('');
              }}
              className="space-y-2 pb-3 border-b border-slate-800/80"
            >
              <input
                type="text"
                value={newReminderText}
                onChange={(e) => setNewReminderText(e.target.value)}
                placeholder={pick(
                  'Thêm nhắc hẹn mới...',
                  'Add a new reminder...',
                  '添加新提醒...'
                )}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={newReminderDate}
                  onChange={(e) => setNewReminderDate(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!newReminderText.trim()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{pick('Tạo', 'Add', '添加')}</span>
                </button>
              </div>
            </form>

            {roomReminders.length === 0 ? (
              <div className="py-10 text-center text-slate-500 space-y-1.5">
                <Clock className="w-8 h-8 mx-auto text-slate-700" />
                <p className="text-xs font-medium text-slate-400">
                  {pick('Chưa có nhắc hẹn nào.', 'No reminders yet.', '暂无提醒事项。')}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {roomReminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-start justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleRoomReminder(room.id, rem.id)}
                      className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {rem.done ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-medium break-words ${
                            rem.done ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {rem.text}
                        </p>
                        {rem.dueAt && (
                          <p className="text-[10.5px] text-emerald-400/90 mt-0.5 tabular-nums">
                            {new Date(rem.dueAt).toLocaleString(localeTag)}
                          </p>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRoomReminder(room.id, rem.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                      title={pick('Xóa nhắc hẹn', 'Delete reminder', '删除提醒')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SUB-VIEW: TRANSLATE MESSAGES (ONLY TRANSLATES WHEN SWITCH IS ON) */}
        {subView === 'translate' && (
          <div className="p-3.5 space-y-3">
            {/* Toggle Card */}
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                  isRoomTranslationEnabled
                    ? 'bg-sky-500/15 border-sky-500/35 text-sky-400'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}>
                  <Languages className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {pick('Tự động dịch tin nhắn', 'Auto-translate messages', '自动翻译消息')}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {isRoomTranslationEnabled
                      ? `${activeRoomTranslationLangObj.flag} ${activeRoomTranslationLangObj.name}`
                      : pick('Đang tắt · Bật để dịch cuộc trò chuyện này', 'Off · Enable to translate this chat', '已关闭 · 开启以翻译此对话')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isRoomTranslationEnabled}
                onClick={() =>
                  setRoomTranslation(room.id, {
                    enabled: !isRoomTranslationEnabled,
                    targetLang: effectiveRoomTranslationLang,
                  })
                }
                className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                  isRoomTranslationEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <div
                  className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    isRoomTranslationEnabled ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed px-0.5">
              {isRoomTranslationEnabled
                ? pick(
                    'Tin nhắn văn bản sẽ được dịch tự động sang ngôn ngữ bạn chọn (chỉ hiển thị trên thiết bị của bạn).',
                    'Text messages will automatically translate into your chosen language (visible only to you).',
                    '文本消息将自动翻译为您选择的语言（仅在您的设备上显示）。'
                  )
                : pick(
                    'Khi tắt, mọi tin nhắn giữ nguyên văn bản gốc. Bật công tắc phía trên để dịch sang ngôn ngữ bên dưới.',
                    'When off, all messages stay in their original text. Turn on the switch above to translate.',
                    '关闭时所有消息保持原文。开启上方开关即可翻译为下方所选语言。'
                  )}
            </p>

            {/* Quick sync with global Message Language */}
            <button
              type="button"
              onClick={() =>
                setRoomTranslation(room.id, {
                  enabled: isRoomTranslationEnabled,
                  targetLang: messageLang,
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900/70 hover:bg-slate-800/80 border border-slate-800 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-200 truncate">
                  {pick('Dùng ngôn ngữ tin nhắn mặc định', 'Use default message language', '使用默认消息语言')}
                </div>
                <div className="text-[11px] text-emerald-400 truncate mt-0.5">
                  {defaultMessageLangObj.flag} {defaultMessageLangObj.name}
                </div>
              </div>
              {effectiveRoomTranslationLang === messageLang && (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
            </button>

            {/* Search 33 world languages */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={translateSearchQuery}
                onChange={(e) => setTranslateSearchQuery(e.target.value)}
                placeholder={pick('Tìm ngôn ngữ...', 'Search languages...', '搜索语言...')}
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div translate="no" className="notranslate space-y-1">
              {languages
                .filter((lang) => {
                  const q = translateSearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    lang.name.toLowerCase().includes(q) ||
                    lang.label.toLowerCase().includes(q) ||
                    lang.code.toLowerCase().includes(q)
                  );
                })
                .map((lang) => {
                  const isSelected = effectiveRoomTranslationLang === lang.code;
                  return (
                    <button
                      key={`room_tr_${lang.code}`}
                      type="button"
                      onClick={() =>
                        setRoomTranslation(room.id, {
                          enabled: isRoomTranslationEnabled,
                          targetLang: lang.code,
                        })
                      }
                      className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-500/15 border border-sky-500/40 text-sky-200'
                          : 'bg-slate-900/40 hover:bg-slate-900 border border-transparent text-slate-300 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base leading-none shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{lang.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{lang.label}</div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-sky-400 shrink-0" />}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* SUB-VIEW: EDIT GROUP STRUCTURE */}
        {subView === 'edit_group' && canEditRoom && (
          <form onSubmit={handleSaveInfo} className="p-3.5 space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-slate-300">
                  {pick('Ảnh đại diện & Màu nhóm', 'Group Avatar & Color', '群头像与颜色')}
                </label>
                {avatarSaveSuccess && (
                  <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                    <Check className="w-3 h-3" /> {pick('Đã chọn', 'Selected', '已选择')}
                  </span>
                )}
              </div>

              <div
                className={`flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/70 border transition-all ${
                  isDraggingAvatar
                    ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                    : 'border-slate-800'
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingAvatar(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingAvatar(false);
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingAvatar(false);
                  const files = e.dataTransfer.files;
                  if (files && files.length > 0 && files[0].type.startsWith('image/')) {
                    const compressed = await compressImage(files[0]);
                    setCustomAvatar(compressed);
                    setAvatarSaveSuccess(true);
                    setTimeout(() => setAvatarSaveSuccess(false), 2500);
                  }
                }}
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-base shrink-0 border border-white/10 overflow-hidden relative group cursor-pointer"
                  style={{ backgroundColor: selectedColor }}
                  onClick={() => {
                    if (customAvatar) {
                      setViewingZoomImage({ url: customAvatar, name: roomName });
                    } else {
                      fileInputRef.current?.click();
                    }
                  }}
                >
                  {customAvatar ? (
                    <img src={customAvatar} alt="Room" className="w-full h-full object-cover" />
                  ) : (
                    <span>{(roomName || room.name || 'R').charAt(0).toUpperCase()}</span>
                  )}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Eye className="w-4 h-4 text-white" />
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-[11px] font-semibold text-emerald-300 border border-emerald-500/40 flex items-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3 h-3" />
                      <span>{customAvatar ? pick('Đổi ảnh', 'Change', '更换') : pick('Tải ảnh', 'Upload', '上传')}</span>
                    </button>
                    {customAvatar && (
                      <button
                        type="button"
                        onClick={() => setCustomAvatar('')}
                        className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] cursor-pointer"
                      >
                        {pick('Xóa', 'Remove', '删除')}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    {AVATAR_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setSelectedColor(col)}
                        className={`w-4.5 h-4.5 rounded-full transition-transform cursor-pointer ${
                          selectedColor === col
                            ? 'scale-110 ring-2 ring-white'
                            : 'hover:scale-105 opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-300">
                {pick('Tên nhóm', 'Group Name', '群聊名称')}
              </label>
              <input
                type="text"
                required
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={pick('Nhập tên phòng...', 'Enter room name...', '输入房间名称...')}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-300">
                {pick('Mô tả nhóm', 'Group Description', '群简介')}
              </label>
              <input
                type="text"
                value={roomDesc}
                onChange={(e) => setRoomDesc(e.target.value)}
                placeholder={pick(
                  'Mô tả mục đích nhóm chat...',
                  'Describe the purpose of this chat group...',
                  '描述此群聊的用途...'
                )}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              {saveSuccess ? (
                <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {pick('Đã lưu thay đổi', 'Saved', '已保存')}
                </span>
              ) : hasUnsavedChanges ? (
                <span className="text-[11px] text-amber-400">
                  {pick('Chưa lưu', 'Unsaved', '未保存')}
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
              >
                {isSaving ? pick('Đang lưu...', 'Saving...', '保存中...') : pick('Lưu thay đổi', 'Save Changes', '保存更改')}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Auxiliary Modals rendered safely via ViewportModalPortal */}
      <ResetServerModal
        isOpen={showResetServerModal}
        onClose={() => setShowResetServerModal(false)}
        roomId={room.id}
        roomName={isOfficial ? getAnnouncementRoomTitle(currentLang) : room.name}
        totalMessagesCount={messages.length}
        isAutoWeeklyEnabled={Boolean(room.autoWeeklyReset)}
      />

      {viewingZoomImage && (
        <ZoomableImageViewerModal
          isOpen={Boolean(viewingZoomImage)}
          onClose={() => setViewingZoomImage(null)}
          imageUrl={viewingZoomImage.url}
          imageName={viewingZoomImage.name || pick('Hình ảnh', 'Image', '图片')}
        />
      )}

      {showCreateGroupModal && (
        <ViewportModalPortal onClose={() => setShowCreateGroupModal(false)}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
            <form
              onSubmit={handleCreateGroupWithPeer}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>{pick('Tạo nhóm trò chuyện', 'Create Group Chat', '发起群聊')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateGroupModal(false)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400">
                {pick(
                  'Tạo nhóm mới cùng với {name}.',
                  'Create a new group chat with {name}.',
                  '与 {name} 创建新群聊。'
                ).replace('{name}', dmPeer?.displayName || '')}
              </p>
              <input
                type="text"
                required
                autoFocus
                value={groupWithPeerName}
                onChange={(e) => setGroupWithPeerName(e.target.value)}
                placeholder={pick('Nhập tên nhóm...', 'Enter group name...', '输入群名称...')}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateGroupModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy', 'Cancel', '取消')}
                </button>
                <button
                  type="submit"
                  disabled={isCreatingGroup || !groupWithPeerName.trim()}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {isCreatingGroup
                    ? pick('Đang tạo...', 'Creating...', '创建中...')
                    : pick('Tạo nhóm', 'Create Group', '创建群聊')}
                </button>
              </div>
            </form>
          </div>
        </ViewportModalPortal>
      )}

      {showClearConfirm && (
        <ViewportModalPortal onClose={() => setShowClearConfirm(false)}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3">
              <h3 className="text-sm font-bold text-white">
                {pick('Xóa lịch sử trò chuyện', 'Clear chat history', '清空聊天记录')}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {pick(
                  'Toàn bộ tin nhắn trước thời điểm hiện tại trong cuộc trò chuyện này sẽ được ẩn khỏi thiết bị của bạn. Các thành viên khác vẫn giữ nguyên lịch sử của họ.',
                  'All messages prior to now in this conversation will be cleared from your view. Other participants keep their copy.',
                  '此会话中当前时间之前的消息将从您的视图中清除，其他成员的聊天记录不受影响。'
                )}
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy', 'Cancel', '取消')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearRoomHistoryForUser(room.id, Date.now());
                    onClearHistory?.();
                    setShowClearConfirm(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  {pick('Xóa lịch sử', 'Clear History', '确认清空')}
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {showDissolveModal && (
        <ViewportModalPortal onClose={() => setShowDissolveModal(false)}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/90 backdrop-blur-md">
            <div className="bg-slate-900 border border-rose-500/40 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3">
              <div className="flex items-center gap-2.5 text-rose-400">
                <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    {pick('Giải tán nhóm', 'Dissolve Group', '解散群组')}
                  </h3>
                  <p className="text-[10px] text-rose-300">
                    {pick(
                      'Lời nhắn sẽ được gửi tới tất cả thành viên trong phòng!',
                      'A notification message will be sent to all members in the room!',
                      '解散通知将发送给房间内所有成员！'
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  {pick('Nội dung lời nhắn thông báo:', 'Farewell notice content:', '告别通知内容：')}
                </label>
                <textarea
                  rows={3}
                  value={finalMessage}
                  onChange={(e) => setFinalMessage(e.target.value)}
                  className="w-full p-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDissolveModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy bỏ', 'Cancel', '取消')}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDissolveRoom}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isDeleting
                    ? pick('Đang xóa...', 'Deleting...', '删除中...')
                    : pick('Giải tán nhóm', 'Dissolve Group', '解散群组')}
                  <Send className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {showLeaveConfirm && (
        <ViewportModalPortal onClose={() => setShowLeaveConfirm(false)}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3">
              <h3 className="text-sm font-bold text-white">
                {pick('Rời khỏi phòng', 'Leave Room', '退出房间')}
              </h3>
              <p className="text-xs text-slate-300">
                {pick(
                  'Bạn có chắc chắn muốn rời khỏi phòng "{name}"?',
                  'Are you sure you want to leave room "{name}"?',
                  '您确定要退出房间“{name}”吗？'
                ).replace('{name}', room.name)}
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowLeaveConfirm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy bỏ', 'Cancel', '取消')}
                </button>
                <button
                  type="button"
                  onClick={executeLeaveRoom}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
                >
                  {pick('Rời phòng', 'Leave', '退出')}
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}
    </div>
  );

  if (variant === 'docked') {
    return (
      <aside className="fixed inset-0 z-[80] md:static md:z-auto w-full md:w-[314px] lg:w-[336px] shrink-0 h-full md:border-l border-slate-800/90 flex flex-col overflow-hidden">
        {panelBody}
      </aside>
    );
  }

  return (
    <ViewportModalPortal onClose={onClose}>
      <div
        className="fixed inset-0 z-[90] flex justify-end bg-slate-950/60 animate-in fade-in duration-150 overscroll-none"
        onClick={onClose}
      >
        <div
          className="w-full max-w-[360px] h-full border-l border-slate-800 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {panelBody}
        </div>
      </div>
    </ViewportModalPortal>
  );
};
