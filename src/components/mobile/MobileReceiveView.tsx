import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  orderBy, 
  doc, 
  updateDoc, 
  deleteDoc 
} from 'firebase/firestore';
import { DirectTransfer } from '../../types';
import { P2PReceivedFile, clsendWebRtcClient } from '../../utils/webrtcP2P';
import { 
  Download, 
  FileText, 
  Check, 
  Copy, 
  CheckCheck, 
  Eye, 
  Trash2,
  X, 
  Smartphone, 
  Clock, 
  Sparkles, 
  Inbox,
  AlertCircle,
  FileCheck,
  Ban,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';
import { downloadFileSafely } from '../../utils/fileDownload';
import { formatFileSize } from '../../utils/device';
import { FileDocIcon } from '../FileDocIcon';
import { renderClickableText } from '../../utils/textFormat';
import { useLanguage, pickLang, getLocaleTag } from '../../context/LanguageContext';
import { openMediaInLargeViewer } from '../../utils/mediaViewerSession';
import { inspectFileSecurity } from '../../utils/fileSecurity';
import { usePeerSafety } from '../../utils/peerSafety';

export const MobileReceiveView: React.FC = () => {
  const { currentUser, settings, updateSettings } = useAuth();
  const { t, currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const { blockedSet, guardMode, blockPeer } = usePeerSafety();
  const [transfers, setTransfers] = useState<DirectTransfer[]>([]);
  const [p2pTransfers, setP2pTransfers] = useState<DirectTransfer[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const mergedTransfers = React.useMemo(() => {
    const p2pKeys = new Set(
      p2pTransfers.map((p) => `${p.senderId || ''}|${p.fileName || ''}|${p.fileSize || 0}`)
    );
    const filteredCloud = transfers.filter((item) => {
      if (item.transferMode === 'p2p_webrtc' && !item.fileUrl && !item.fileData) {
        const k = `${item.senderId || ''}|${item.fileName || ''}|${item.fileSize || 0}`;
        if (p2pKeys.has(k)) return false;
      }
      return true;
    });
    const combined = [...p2pTransfers, ...filteredCloud].filter((item) => {
      if (item.senderId && blockedSet.has(item.senderId)) return false;
      if (guardMode === 'verified_only' && item.senderId?.startsWith('guest_')) return false;
      return true;
    });
    combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return combined;
  }, [p2pTransfers, transfers, blockedSet, guardMode]);

  // Real-time listener for transfers directed to this user/device
  useEffect(() => {
    if (!currentUser) return;

    const transfersRef = collection(db, 'transfers');
    const q = query(
      transfersRef,
      where('receiverId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: DirectTransfer[] = [];
      snapshot.docs.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as DirectTransfer);
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setTransfers(list);
    }, (err) => {
      console.warn('MobileReceiveView transfers listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;
    const mapP2PToTransfer = (detail: P2PReceivedFile): DirectTransfer => ({
      id: detail.id,
      senderId: detail.senderUid,
      senderName: detail.senderName,
      senderDevice: detail.senderDevice,
      receiverId: currentUser.uid,
      receiverName: settings.deviceName,
      fileName: detail.fileName,
      fileSize: detail.fileSize,
      fileType: detail.fileType,
      fileUrl: detail.blobUrl,
      transferMode: 'p2p_webrtc',
      status: 'completed',
      createdAt: detail.receivedAt,
    });

    const recent = clsendWebRtcClient.getRecentReceivedFiles().filter((d) => Boolean(d.blobUrl));
    if (recent.length > 0) {
      setP2pTransfers((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        const added = recent.filter((d) => !existingIds.has(d.id)).map(mapP2PToTransfer);
        return added.length > 0 ? [...added, ...prev].slice(0, 30) : prev;
      });
    }

    const onP2PReceived = (ev: Event) => {
      const detail = (ev as CustomEvent<P2PReceivedFile>).detail;
      if (!detail || !detail.blobUrl) return;
      const item = mapP2PToTransfer(detail);
      setP2pTransfers((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 30));
    };
    window.addEventListener('clsend:p2p-received', onP2PReceived as EventListener);
    return () => window.removeEventListener('clsend:p2p-received', onP2PReceived as EventListener);
  }, [currentUser?.uid, settings.deviceName]);

  const handleDownload = (transfer: DirectTransfer) => {
    if (transfer.fileName) {
      const safety = inspectFileSecurity({ name: transfer.fileName, type: transfer.fileType });
      if (!safety.isSafe) {
        showToast(safety.error || pick('Tệp nguy hiểm đã bị chặn.', 'Dangerous file blocked.', '危险文件已被拦截。'));
        return;
      }
    }

    const source = transfer.fileUrl || transfer.fileData;
    if (!source || !transfer.fileName) return;

    if (!transfer.id.startsWith('p2p_')) {
      void updateDoc(doc(db, 'transfers', transfer.id), { status: 'completed' }).catch(() => {});
    }

    void downloadFileSafely(source, transfer.fileName, undefined, [transfer.id]);
  };

  const handleBlockSender = (item: DirectTransfer) => {
    if (!item.senderId || item.senderId === 'u_clsend_official') return;
    blockPeer({
      uid: item.senderId,
      name: item.senderName,
      deviceName: item.senderDevice,
      reason: 'spam_or_unwanted',
    });
    showToast(
      pick('Đã chặn "{name}".', 'Blocked "{name}".', '已屏蔽 “{name}”。')
        .replace('{name}', item.senderDevice || item.senderName || 'Guest')
    );
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast(pick('Đã sao chép nội dung văn bản!', 'Copied text content!', '已复制文本内容！'));
    setTimeout(() => setCopiedId(null), 2500);

    try {
      updateDoc(doc(db, 'transfers', id), { status: 'completed' }).catch(() => {});
    } catch {}
  };

  const handleDeleteTransfer = async (id: string) => {
    if (id.startsWith('p2p_')) {
      setP2pTransfers((prev) => prev.filter((item) => item.id !== id));
      showToast(pick('Đã xóa mục khỏi danh sách', 'Removed item from list', '已从列表中删除'));
      return;
    }
    try {
      await deleteDoc(doc(db, 'transfers', id));
      showToast(pick('Đã xóa mục khỏi danh sách', 'Removed item from list', '已从列表中删除'));
    } catch {
      showToast(pick('Không thể xóa mục', 'Unable to delete item', '无法删除此项'));
    }
  };

  const handleClearAll = async () => {
    try {
      const promises = transfers.map((t) => deleteDoc(doc(db, 'transfers', t.id)));
      await Promise.all(promises);
      showToast(pick('Đã xóa toàn bộ lịch sử nhận', 'Cleared all receive history', '已清空接收记录'));
    } catch {
      showToast(pick('Không thể xóa lịch sử', 'Unable to clear history', '无法清空记录'));
    }
  };

  return (
    <div className="w-full max-w-md mx-auto flex-1 flex flex-col px-3 py-2.5 space-y-2.5 overscroll-contain no-scrollbar">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-3.5 right-3.5 z-50 p-2.5 rounded-2xl bg-emerald-950/95 border border-emerald-500/50 text-emerald-200 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <FileCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1 truncate">{toastMessage}</span>
        </div>
      )}

      {/* Top Header Card */}
      <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 shadow-md">
        <div className="min-w-0">
          <h2 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
            <span>{t('receive.history_title')}</span>
            <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono tabular-nums">
              {mergedTransfers.length}
            </span>
          </h2>
          <p className="text-[10.5px] text-slate-400 truncate">{t('receive.history_sub')}</p>
        </div>

        {mergedTransfers.length > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="px-2 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[10.5px] font-semibold flex items-center gap-1 active:scale-95 transition-all shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            <span>{t('receive.clear_all')}</span>
          </button>
        )}
      </div>

      {/* Transfers List */}
      {mergedTransfers.length === 0 ? (
        <div className="flex-1 min-h-[220px] rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-500">
            <Inbox className="w-5 h-5" />
          </div>
          <p className="text-xs font-bold text-slate-300">{t('receive.empty_title')}</p>
          <p className="text-[11px] text-slate-500 max-w-[240px]">
            {t('receive.empty_sub')}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {mergedTransfers.map((item) => {
            const isText = Boolean(item.textContent);
            const isCompleted = item.status === 'completed';
            const isUnsafeFile = item.fileName
              ? !inspectFileSecurity({ name: item.fileName, type: item.fileType }).isSafe
              : false;
            const isGuestSender = Boolean(item.senderId?.startsWith('guest_'));

            return (
              <div
                key={item.id}
                className={`p-2.5 rounded-xl border transition-all shadow-sm space-y-2 ${
                  isUnsafeFile
                    ? 'bg-rose-950/30 border-rose-500/40'
                    : isCompleted
                    ? 'bg-slate-900/70 border-slate-800/80'
                    : 'bg-gradient-to-b from-slate-850 to-slate-900 border-emerald-500/40 ring-1 ring-emerald-500/20'
                }`}
              >
                {/* Card Header: Sender Info & Time */}
                <div className="flex items-center justify-between gap-1.5 border-b border-slate-800/80 pb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 text-[10px] font-bold">
                      {item.senderName ? item.senderName.charAt(0).toUpperCase() : 'G'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <h4 className="text-[11px] font-bold text-white truncate">{item.senderName}</h4>
                        {isGuestSender ? (
                          <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[9px] text-slate-400 truncate">
                        {item.senderDevice || pick('Thiết bị', 'Device', '设备')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[9px] text-slate-500 tabular-nums">
                      {new Date(item.createdAt).toLocaleTimeString(getLocaleTag(currentLang), { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {item.senderId && item.senderId !== 'u_clsend_official' && (
                      <button
                        type="button"
                        onClick={() => handleBlockSender(item)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md"
                        title={pick('Chặn người gửi', 'Block sender', '屏蔽发送者')}
                      >
                        <Ban className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteTransfer(item.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md"
                      title={pick('Xóa', 'Delete', '删除')}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Content Payload */}
                {isText ? (
                  <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1.5">
                    <div className="text-[11px] text-slate-200 break-words whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">
                      {renderClickableText(item.textContent || '')}
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleCopyText(item.textContent || '', item.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 shadow-sm active:scale-95 transition-all"
                      >
                        {copiedId === item.id ? (
                          <>
                            <CheckCheck className="w-3 h-3" />
                            <span>{t('receive.copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{t('receive.copy_text')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    {(() => {
                      const mediaSrc = item.fileUrl || item.fileData || '';
                      const isImg = Boolean((item.fileType && item.fileType.startsWith('image/')) || /\.(jpg|jpeg|png|webp|gif|svg|bmp|heic|heif|avif)([?#&]|$)/i.test(item.fileName || '') || item.fileData?.startsWith('data:image'));
                      const isVid = Boolean((item.fileType && item.fileType.startsWith('video/')) || /\.(mp4|webm|mov|mkv|avi|m4v|3gp|flv|wmv|ts|ogv|mts)([?#&]|$)/i.test(item.fileName || ''));
                      const openReceivedMedia = () => {
                        if (!mediaSrc) return;
                        if (!isImg && !isVid) return;
                        openMediaInLargeViewer({
                          source: 'cloud',
                          activeItem: {
                            id: item.id,
                            name: item.fileName || (isVid ? t('player.video_label') : t('player.image_label')),
                            title: item.fileName || (isVid ? t('player.video_label') : t('player.image_label')),
                            src: mediaSrc,
                            thumbnail: item.fileData?.startsWith('data:image') ? item.fileData : null,
                            size: item.fileSize,
                            type: isVid ? 'video' : 'image',
                            mimeType: item.fileType,
                            senderName: item.senderName,
                            createdAt: item.createdAt,
                          },
                        });
                      };

                      return (
                        <>
                          {/* Thumbnail / Icon */}
                          {item.fileData && item.fileData.startsWith('data:image') ? (
                            <img
                              src={item.fileData}
                              alt={item.fileName}
                              onClick={() => (isVid || item.fileUrl ? openReceivedMedia() : setPreviewImage(item.fileData || null))}
                              className="w-11 h-11 rounded-lg object-cover border border-slate-700 shrink-0 cursor-pointer"
                            />
                          ) : (
                            <div
                              onClick={() => (isVid || isImg) && openReceivedMedia()}
                              className={`w-11 h-11 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0 ${(isVid || isImg) ? 'cursor-pointer' : ''}`}
                            >
                              <FileDocIcon fileName={item.fileName} mimeType={item.fileType} size="sm" />
                            </div>
                          )}

                          {/* File Meta & Download Button */}
                          <div className="flex-1 min-w-0 space-y-1">
                            <div>
                              <h4 className="text-[11px] font-bold text-white truncate" title={item.fileName}>
                                {item.fileName}
                              </h4>
                              <p className="text-[10px] text-slate-400">
                                {formatFileSize(item.fileSize)}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {isUnsafeFile ? (
                                <span className="flex-1 py-1 px-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 font-semibold text-[10.5px] flex items-center gap-1">
                                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                  <span>{pick('Đã chặn tệp nguy hiểm', 'Dangerous file blocked', '危险文件已拦截')}</span>
                                </span>
                              ) : (
                                <>
                                  {(isVid || isImg) && mediaSrc && (
                                    <button
                                      type="button"
                                      onClick={openReceivedMedia}
                                      className="py-1 px-2.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 font-semibold text-[11px] flex items-center justify-center gap-1 active:scale-95 transition-all"
                                      title={isVid ? pick('Xem video', 'Watch video', '观看视频') : pick('Xem ảnh', 'View image', '查看图片')}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{pick('Xem', 'View', '查看')}</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleDownload(item)}
                                    className="flex-1 py-1 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-all"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>{t('receive.download')}</span>
                                  </button>
                                </>
                              )}

                              {!isCompleted && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTransfer(item.id)}
                                  className="py-1 px-2 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-300 hover:text-rose-300 border border-slate-700 font-semibold text-[10.5px] flex items-center justify-center gap-1 active:scale-95 transition-all"
                                  title={t('receive.reject')}
                                >
                                  <X className="w-3 h-3 text-rose-400" />
                                  <span>{t('receive.reject')}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Image Preview */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4 animate-in fade-in"
        >
          <img
            src={previewImage}
            alt="Preview"
            className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800/80 text-white font-bold"
          >
            {pick('Đóng', 'Close', '关闭')} ✕
          </button>
        </div>
      )}
    </div>
  );
};
