import { collection, addDoc, query, where, onSnapshot, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { storeFileBlobLocally } from './idbStorage';
import { allowIncomingFromPeer } from './peerSafety';
import { inspectFileSecurity } from './fileSecurity';

export interface P2PReceivedFile {
  id: string;
  senderUid: string;
  senderDeviceId: string;
  senderName: string;
  senderDevice: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  blob: Blob;
  blobUrl: string;
  receivedAt: string;
}

type P2PReceiveListener = (item: P2PReceivedFile) => void;

const READ_BLOCK_SIZE = 4 * 1024 * 1024; // 4 MB read-ahead blocks eliminate per-64KB File.slice IPC overhead
const HIGH_WATER_MARK = 8 * 1024 * 1024; // 8 MB SCTP pipeline buffer keeps LAN wire saturated
const LOW_WATER_MARK = 2 * 1024 * 1024;
const PROGRESS_THROTTLE_MS = 90;

function isMobileClient(): boolean {
  return typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
}

function getMaxP2PThresholdBytes(): number {
  return isMobileClient() ? 250 * 1024 * 1024 : 500 * 1024 * 1024;
}

function getNegotiatedChunkSize(pc: RTCPeerConnection): number {
  const maxMsg = pc.sctp?.maxMessageSize;
  if (typeof maxMsg === 'number' && maxMsg > 0) {
    if (maxMsg >= 262144) return 240 * 1024;
    if (maxMsg >= 131072) return 120 * 1024;
    if (maxMsg >= 65536) return 64 * 1024;
    return Math.max(16384, Math.floor(maxMsg * 0.9));
  }
  return 64 * 1024;
}

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const turnUrl = (import.meta as any).env?.VITE_TURN_URL;
  const turnUser = (import.meta as any).env?.VITE_TURN_USERNAME;
  const turnCred = (import.meta as any).env?.VITE_TURN_CREDENTIAL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      ...(turnUser ? { username: turnUser } : {}),
      ...(turnCred ? { credential: turnCred } : {}),
    });
  }
  return servers;
}

interface IncomingPeerSession {
  pc: RTCPeerConnection;
  senderUid: string;
  senderDeviceId: string;
  activeChannels: number;
  idleCloseTimer: any;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
}

class WebRtcP2PClient {
  private ws: WebSocket | null = null;
  private uid = '';
  private deviceId = '';
  private displayName = '';
  private deviceName = '';
  private reconnectTimer: any = null;
  private reconnectDelayMs = 1500;
  private intentionalClose = false;
  private wsConnectedOnce = false;

  private fsUnsubscribe: (() => void) | null = null;
  private fsFallbackTimer: any = null;
  private processedSignalIds = new Set<string>();

  private checkResolvers = new Map<string, (online: boolean) => void>();
  private incomingSessions = new Map<string, IncomingPeerSession>();
  private outgoingHandlers = new Map<string, (msg: any) => void>();
  private receiveListeners = new Set<P2PReceiveListener>();
  private recentReceived: P2PReceivedFile[] = [];

  connect(uid: string, deviceId: string, displayName: string, deviceName: string) {
    if (typeof window === 'undefined' || !uid || !deviceId) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) &&
      this.uid === uid &&
      this.deviceId === deviceId
    ) {
      return;
    }

    this.uid = uid;
    this.deviceId = deviceId;
    this.displayName = displayName;
    this.deviceName = deviceName;
    this.intentionalClose = false;

    this.openSocket();

    // If WebSocket isn't open within 1.8s (e.g. serverless deployment without WS), enable Firestore signaling fallback
    if (this.fsFallbackTimer) clearTimeout(this.fsFallbackTimer);
    this.fsFallbackTimer = setTimeout(() => {
      if (!this.intentionalClose && (!this.ws || this.ws.readyState !== WebSocket.OPEN)) {
        this.enableFirestoreSignaling();
      }
    }, 1800);
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.fsFallbackTimer) {
      clearTimeout(this.fsFallbackTimer);
      this.fsFallbackTimer = null;
    }
    this.disableFirestoreSignaling();
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
  }

  onFileReceived(cb: P2PReceiveListener): () => void {
    this.receiveListeners.add(cb);
    return () => this.receiveListeners.delete(cb);
  }

  getRecentReceivedFiles(): P2PReceivedFile[] {
    return [...this.recentReceived];
  }

  private recordReceivedFile(item: P2PReceivedFile) {
    this.recentReceived = [item, ...this.recentReceived.filter((x) => x.id !== item.id)].slice(0, 30);
    this.receiveListeners.forEach((cb) => {
      try {
        cb(item);
      } catch {}
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('clsend:p2p-received', { detail: item }));
    }
  }

  private enableFirestoreSignaling() {
    if (this.fsUnsubscribe || !this.uid || this.intentionalClose) return;
    try {
      const q = query(collection(db, 'p2p_signals'), where('toUid', '==', this.uid));
      this.fsUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const now = Date.now();
          snapshot.docChanges().forEach((change) => {
            if (change.type !== 'added') return;
            const docId = change.doc.id;
            if (this.processedSignalIds.has(docId)) return;
            this.processedSignalIds.add(docId);
            if (this.processedSignalIds.size > 400) {
              const first = this.processedSignalIds.values().next().value;
              if (first) this.processedSignalIds.delete(first);
            }

            const data: any = change.doc.data();
            // Ignore signals targeted at a different device of the same account
            if (data?.toDeviceId && this.deviceId && data.toDeviceId !== this.deviceId) {
              return;
            }
            // Ignore stale signals older than 45s
            if (typeof data?.createdAtMs === 'number' && now - data.createdAtMs > 45000) {
              deleteDoc(change.doc.ref).catch(() => {});
              return;
            }
            deleteDoc(change.doc.ref).catch(() => {});
            this.handleMessage(data);
          });
        },
        () => {}
      );
    } catch {}
  }

  private disableFirestoreSignaling() {
    if (this.fsUnsubscribe) {
      try {
        this.fsUnsubscribe();
      } catch {}
      this.fsUnsubscribe = null;
    }
  }

  private openSocket() {
    if (typeof window === 'undefined' || this.intentionalClose || !this.uid) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/signaling`;

    try {
      const sock = new WebSocket(wsUrl);
      this.ws = sock;

      sock.onopen = () => {
        this.wsConnectedOnce = true;
        this.reconnectDelayMs = 1500;
        this.disableFirestoreSignaling();
        this.sendRaw({
          type: 'peer:register',
          uid: this.uid,
          deviceId: this.deviceId,
          displayName: this.displayName,
          deviceName: this.deviceName,
        });
      };

      sock.onmessage = (ev) => {
        let msg: any;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;
        this.handleMessage(msg);
      };

      sock.onclose = () => {
        if (this.ws === sock) this.ws = null;
        if (!this.intentionalClose && this.uid) {
          if (!this.wsConnectedOnce) {
            this.enableFirestoreSignaling();
          }
          this.scheduleReconnect();
        }
      };

      sock.onerror = () => {
        // Closed handler handles reconnect cleanly
      };
    } catch {
      this.enableFirestoreSignaling();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.intentionalClose) return;
    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(20000, Math.round(this.reconnectDelayMs * 1.6));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private sendRaw(payload: Record<string, unknown>, allowFirestoreFallback = false): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return true;
      } catch {}
    }

    if (allowFirestoreFallback && payload.toUid && this.uid) {
      this.enableFirestoreSignaling();
      const serialized = JSON.parse(
        JSON.stringify({
          ...payload,
          fromUid: this.uid,
          fromDeviceId: this.deviceId,
          createdAtMs: Date.now(),
        })
      );
      void addDoc(collection(db, 'p2p_signals'), serialized).catch(() => {});
      return true;
    }

    return false;
  }

  private handleMessage(msg: any) {
    const type = String(msg.type || '');
    if (type === 'peer:ping') {
      this.sendRaw({ type: 'peer:ping' });
      return;
    }
    if (type === 'peer:check_result' && msg.requestId) {
      const resolver = this.checkResolvers.get(String(msg.requestId));
      if (resolver) {
        this.checkResolvers.delete(String(msg.requestId));
        resolver(Boolean(msg.online));
      }
      return;
    }

    const sid = String(msg.transferSessionId || '');
    if (sid && this.outgoingHandlers.has(sid)) {
      this.outgoingHandlers.get(sid)!(msg);
      return;
    }

    if (type === 'p2p:offer' && sid && msg.sdp) {
      void this.handleIncomingOffer(msg);
    } else if (type === 'p2p:ice' && sid && msg.candidate) {
      const sess = this.incomingSessions.get(sid);
      if (sess) {
        if (!sess.remoteDescSet) {
          sess.pendingIce.push(msg.candidate);
        } else {
          void sess.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      }
    } else if (type === 'p2p:cancel' && sid) {
      const sess = this.incomingSessions.get(sid);
      if (sess) {
        if (sess.idleCloseTimer) clearTimeout(sess.idleCloseTimer);
        try {
          sess.pc.close();
        } catch {}
        this.incomingSessions.delete(sid);
      }
    }
  }

  private async handleIncomingOffer(msg: any) {
    const sid = String(msg.transferSessionId);
    const senderUid = String(msg.fromUid || '');
    const senderDeviceId = String(msg.fromDeviceId || '');

    if (!allowIncomingFromPeer(senderUid)) {
      this.sendRaw(
        {
          type: 'p2p:cancel',
          transferSessionId: sid,
          toUid: senderUid,
          toDeviceId: senderDeviceId,
          reason: 'blocked_or_rate_limited',
        },
        true
      );
      return;
    }

    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    const session: IncomingPeerSession = {
      pc,
      senderUid,
      senderDeviceId,
      activeChannels: 0,
      idleCloseTimer: null,
      pendingIce: [],
      remoteDescSet: false,
    };
    this.incomingSessions.set(sid, session);

    const scheduleIdleCleanup = (delayMs = 4000) => {
      if (session.idleCloseTimer) clearTimeout(session.idleCloseTimer);
      session.idleCloseTimer = setTimeout(() => {
        if (session.activeChannels <= 0) {
          try {
            pc.close();
          } catch {}
          this.incomingSessions.delete(sid);
        }
      }, delayMs);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (session.idleCloseTimer) clearTimeout(session.idleCloseTimer);
        this.incomingSessions.delete(sid);
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendRaw(
          {
            type: 'p2p:ice',
            transferSessionId: sid,
            toUid: senderUid,
            toDeviceId: senderDeviceId,
            candidate: ev.candidate,
          },
          true
        );
      }
    };

    pc.ondatachannel = (ev) => {
      const dc = ev.channel;
      dc.binaryType = 'arraybuffer';
      session.activeChannels += 1;
      if (session.idleCloseTimer) {
        clearTimeout(session.idleCloseTimer);
        session.idleCloseTimer = null;
      }

      // Per-channel state so multiple files/channels on 1 RTCPeerConnection never collide
      let meta: any = null;
      let chunks: ArrayBuffer[] = [];
      let receivedBytes = 0;
      let pendingBlobReads: Promise<void> = Promise.resolve();
      let channelDone = false;

      const finalizeFile = (fileIdSuffix: string, expectedSize?: number) => {
        if (!meta) return;
        const mime = meta.fileType || 'application/octet-stream';
        const blob = new Blob(chunks, { type: mime });
        chunks = [];
        const fileSize = Number(expectedSize || meta.fileSize || blob.size);
        const fileId = fileIdSuffix ? `${sid}_${fileIdSuffix}` : sid;
        const blobUrl = URL.createObjectURL(blob);
        const receivedItem: P2PReceivedFile = {
          id: fileId,
          senderUid,
          senderDeviceId,
          senderName: String(meta.senderName || 'Peer'),
          senderDevice: String(meta.senderDevice || 'WebRTC'),
          fileName: String(meta.fileName || 'clsend-p2p-file'),
          fileSize,
          fileType: mime,
          blob,
          blobUrl,
          receivedAt: new Date().toISOString(),
        };

        try {
          dc.send(
            JSON.stringify({
              kind: 'ack',
              transferSessionId: sid,
              fileIndex: meta.fileIndex ?? 0,
              bytes: blob.size,
            })
          );
        } catch {}

        if (blob.size <= 25 * 1024 * 1024) {
          storeFileBlobLocally(fileId, blob).catch(() => {});
        }

        this.recordReceivedFile(receivedItem);
        meta = null;
        receivedBytes = 0;
      };

      dc.onmessage = (msgEv) => {
        if (typeof msgEv.data === 'string') {
          let ctrl: any = null;
          try {
            ctrl = JSON.parse(msgEv.data);
          } catch {
            return;
          }
          if (!ctrl) return;

          if (ctrl.kind === 'meta') {
            const sec = inspectFileSecurity({
              name: String(ctrl.fileName || ''),
              size: Number(ctrl.fileSize || 0),
              type: String(ctrl.fileType || ''),
            });
            if (!sec.isSafe) {
              try {
                dc.close();
              } catch {}
              return;
            }
            meta = { ...ctrl, fileName: sec.sanitizedName };
            chunks = [];
            receivedBytes = 0;
          } else if (ctrl.kind === 'eof') {
            void pendingBlobReads.then(() => {
              const idxSuffix = ctrl.fileIndex !== undefined ? String(ctrl.fileIndex) : '';
              finalizeFile(idxSuffix, Number(ctrl.fileSize || meta?.fileSize || receivedBytes));
            });
          } else if (ctrl.kind === 'session_done') {
            channelDone = true;
            setTimeout(() => {
              try {
                dc.close();
              } catch {}
            }, 150);
          }
          return;
        }

        if (msgEv.data instanceof ArrayBuffer) {
          chunks.push(msgEv.data);
          receivedBytes += msgEv.data.byteLength;
        } else if (msgEv.data instanceof Blob) {
          pendingBlobReads = pendingBlobReads.then(async () => {
            const ab = await msgEv.data.arrayBuffer();
            chunks.push(ab);
            receivedBytes += ab.byteLength;
          });
        }
      };

      dc.onclose = () => {
        session.activeChannels = Math.max(0, session.activeChannels - 1);
        if (channelDone || session.activeChannels <= 0) {
          scheduleIdleCleanup(channelDone ? 400 : 2500);
        }
      };

      dc.onerror = () => {
        session.activeChannels = Math.max(0, session.activeChannels - 1);
        scheduleIdleCleanup(500);
      };
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      session.remoteDescSet = true;
      for (const c of session.pendingIce) {
        void pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      session.pendingIce = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendRaw(
        {
          type: 'p2p:answer',
          transferSessionId: sid,
          toUid: senderUid,
          toDeviceId: senderDeviceId,
          sdp: pc.localDescription,
        },
        true
      );
    } catch {
      this.incomingSessions.delete(sid);
      try {
        pc.close();
      } catch {}
    }
  }

  async checkPeerOnline(targetUid: string, targetDeviceId?: string, timeoutMs = 450): Promise<boolean> {
    // If socket is mid-connect during page startup, wait briefly before probing
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 350);
        const sock = this.ws!;
        const onOpen = () => {
          clearTimeout(timer);
          sock.removeEventListener('open', onOpen);
          setTimeout(resolve, 60);
        };
        sock.addEventListener('open', onOpen);
      });
    }

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      // Allow Firestore signaling fallback if WS isn't hosted (e.g. serverless)
      return Boolean(this.uid && targetUid);
    }

    const reqId = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.checkResolvers.delete(reqId);
        resolve(false);
      }, timeoutMs);
      this.checkResolvers.set(reqId, (online) => {
        clearTimeout(timer);
        resolve(online);
      });
      const ok = this.sendRaw({
        type: 'peer:check',
        requestId: reqId,
        targetUid,
        targetDeviceId,
      });
      if (!ok) {
        clearTimeout(timer);
        this.checkResolvers.delete(reqId);
        resolve(false);
      }
    });
  }

  private async pumpFileOverChannel(params: {
    pc: RTCPeerConnection;
    dc: RTCDataChannel;
    file: File;
    fileIndex: number;
    transferSessionId: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    isAborted: () => boolean;
    onProgress?: (pct: number) => void;
  }): Promise<{ ok: boolean; reason?: string }> {
    const {
      pc,
      dc,
      file,
      fileIndex,
      transferSessionId,
      senderUid,
      senderName,
      senderDevice,
      isAborted,
      onProgress,
    } = params;

    dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = LOW_WATER_MARK;

    const sendChunkSize = getNegotiatedChunkSize(pc);
    let lastProgressAt = 0;

    const emitProgress = (pct: number, force = false) => {
      if (!onProgress) return;
      const now = performance.now();
      if (force || now - lastProgressAt >= PROGRESS_THROTTLE_MS) {
        lastProgressAt = now;
        onProgress(pct);
      }
    };

    const waitBufferDrain = () =>
      new Promise<void>((resolve) => {
        if (dc.bufferedAmount <= LOW_WATER_MARK || dc.readyState !== 'open') {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          dc.removeEventListener('bufferedamountlow', finish);
          clearInterval(poll);
          resolve();
        };
        dc.addEventListener('bufferedamountlow', finish);
        const poll = setInterval(() => {
          if (dc.bufferedAmount <= LOW_WATER_MARK || dc.readyState !== 'open' || isAborted()) {
            finish();
          }
        }, 12);
      });

    return await new Promise<{ ok: boolean; reason?: string }>((resolve) => {
      let ackTimer: any = null;
      let channelSettled = false;

      const finish = (res: { ok: boolean; reason?: string }) => {
        if (channelSettled) return;
        channelSettled = true;
        if (ackTimer) clearTimeout(ackTimer);
        dc.onmessage = null;
        resolve(res);
      };

      dc.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const ctrl = JSON.parse(ev.data);
          if (ctrl.kind === 'ack') {
            emitProgress(100, true);
            finish({ ok: true });
          }
        } catch {}
      };

      dc.onerror = () => finish({ ok: false, reason: 'dc_error' });
      dc.onclose = () => {
        if (!channelSettled) finish({ ok: false, reason: 'channel_closed' });
      };

      const startPump = async () => {
        emitProgress(5, true);
        try {
          dc.send(
            JSON.stringify({
              kind: 'meta',
              transferSessionId,
              fileIndex,
              fileName: file.name,
              fileSize: file.size,
              fileType: file.type || 'application/octet-stream',
              senderUid,
              senderName,
              senderDevice,
            })
          );

          const readBlock = (startOffset: number): Promise<Uint8Array<ArrayBuffer>> | null => {
            if (startOffset >= file.size) return null;
            const endOffset = Math.min(file.size, startOffset + READ_BLOCK_SIZE);
            return file
              .slice(startOffset, endOffset)
              .arrayBuffer()
              .then((ab) => new Uint8Array(ab));
          };

          let offset = 0;
          let nextReadPromise = readBlock(0);

          while (nextReadPromise && !isAborted() && !channelSettled) {
            const block = await nextReadPromise;
            const blockEnd = offset + block.byteLength;
            nextReadPromise = readBlock(blockEnd);

            let pos = 0;
            while (pos < block.byteLength && !isAborted() && !channelSettled) {
              if (dc.readyState !== 'open') {
                finish({ ok: false, reason: 'channel_closed' });
                return;
              }
              if (dc.bufferedAmount > HIGH_WATER_MARK) {
                await waitBufferDrain();
              }
              const chunkEnd = Math.min(block.byteLength, pos + sendChunkSize);
              dc.send(block.subarray(pos, chunkEnd));
              pos = chunkEnd;
              const sentBytes = offset + pos;
              const pct = Math.min(98, 5 + Math.round((sentBytes / Math.max(1, file.size)) * 93));
              emitProgress(pct);
            }

            offset = blockEnd;
          }

          if (isAborted() || channelSettled) return;

          dc.send(
            JSON.stringify({
              kind: 'eof',
              transferSessionId,
              fileIndex,
              fileSize: file.size,
            })
          );
          emitProgress(99, true);

          ackTimer = setTimeout(() => {
            finish({ ok: false, reason: 'ack_timeout' });
          }, 12000);
        } catch {
          finish({ ok: false, reason: 'send_stream_error' });
        }
      };

      if (dc.readyState === 'open') {
        void startPump();
      } else {
        dc.onopen = () => void startPump();
      }
    });
  }

  /**
   * Sends a batch of files over a SINGLE WebRTC peer connection (zero repeated ICE/DTLS handshakes)
   * with up to 2 parallel DataChannels for LocalSend-grade multi-file speed.
   */
  async sendFilesBatchToPeer(params: {
    files: File[];
    targetUid: string;
    targetDeviceId?: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    onFileProgress?: (index: number, pct: number) => void;
    onFileComplete?: (index: number, ok: boolean, reason?: string) => void;
  }): Promise<{ connected: boolean; results: Array<{ ok: boolean; reason?: string }>; transferSessionId?: string }> {
    const {
      files,
      targetUid,
      targetDeviceId,
      senderUid,
      senderName,
      senderDevice,
      onFileProgress,
      onFileComplete,
    } = params;

    const results: Array<{ ok: boolean; reason?: string }> = files.map(() => ({ ok: false, reason: 'not_started' }));
    if (files.length === 0) return { connected: false, results };

    if (typeof RTCPeerConnection === 'undefined') {
      return {
        connected: false,
        results: files.map(() => ({ ok: false, reason: 'webrtc_unsupported' })),
      };
    }

    const maxBytes = getMaxP2PThresholdBytes();
    const eligibleIndices = files
      .map((f, idx) => (f.size <= maxBytes ? idx : -1))
      .filter((idx) => idx >= 0);

    if (eligibleIndices.length === 0) {
      return {
        connected: false,
        results: files.map(() => ({ ok: false, reason: 'exceeds_in_memory_p2p_threshold' })),
      };
    }

    const online = await this.checkPeerOnline(targetUid, targetDeviceId);
    if (!online) {
      return {
        connected: false,
        results: files.map(() => ({ ok: false, reason: 'peer_offline' })),
      };
    }

    const usingWs = Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    const transferSessionId = `p2p_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    const controlDc = pc.createDataChannel('clsend-ctrl', { ordered: true });
    controlDc.binaryType = 'arraybuffer';

    return await new Promise((resolve) => {
      let settled = false;
      let connectionOpened = false;
      let answerReceived = false;
      const pendingIce: RTCIceCandidateInit[] = [];
      let remoteDescSet = false;

      const finishSession = (connected: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(noAnswerTimer);
        clearTimeout(iceOpenTimer);
        this.outgoingHandlers.delete(transferSessionId);
        try {
          controlDc.send(JSON.stringify({ kind: 'session_done', transferSessionId }));
        } catch {}
        setTimeout(() => {
          try {
            pc.close();
          } catch {}
        }, 200);
        resolve({ connected, results, transferSessionId });
      };

      // Fail fast (3.5s) if peer never answers at all; allow 8s once answer is received
      const noAnswerTimer = setTimeout(() => {
        if (!answerReceived && !connectionOpened) {
          this.sendRaw(
            {
              type: 'p2p:cancel',
              transferSessionId,
              toUid: targetUid,
              toDeviceId: targetDeviceId,
            },
            !usingWs
          );
          for (const idx of eligibleIndices) {
            if (results[idx].reason === 'not_started') {
              results[idx] = { ok: false, reason: 'handshake_timeout' };
            }
          }
          finishSession(false);
        }
      }, usingWs ? 3500 : 5000);

      const iceOpenTimer = setTimeout(() => {
        if (!connectionOpened) {
          this.sendRaw(
            {
              type: 'p2p:cancel',
              transferSessionId,
              toUid: targetUid,
              toDeviceId: targetDeviceId,
            },
            !usingWs
          );
          for (const idx of eligibleIndices) {
            if (results[idx].reason === 'not_started') {
              results[idx] = { ok: false, reason: 'ice_timeout' };
            }
          }
          finishSession(false);
        }
      }, usingWs ? 7000 : 9000);

      this.outgoingHandlers.set(transferSessionId, (msg) => {
        const type = String(msg.type || '');
        if (type === 'p2p:answer' && msg.sdp) {
          answerReceived = true;
          clearTimeout(noAnswerTimer);
          void pc
            .setRemoteDescription(new RTCSessionDescription(msg.sdp))
            .then(() => {
              remoteDescSet = true;
              for (const c of pendingIce) {
                void pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
              }
              pendingIce.length = 0;
            })
            .catch(() => {
              for (const idx of eligibleIndices) {
                results[idx] = { ok: false, reason: 'answer_error' };
              }
              finishSession(false);
            });
        } else if (type === 'p2p:ice' && msg.candidate) {
          if (!remoteDescSet) {
            pendingIce.push(msg.candidate);
          } else {
            void pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          }
        } else if (type === 'p2p:peer_offline' || type === 'p2p:decline') {
          for (const idx of eligibleIndices) {
            results[idx] = { ok: false, reason: type };
          }
          finishSession(false);
        }
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendRaw(
            {
              type: 'p2p:ice',
              transferSessionId,
              toUid: targetUid,
              toDeviceId: targetDeviceId,
              candidate: ev.candidate,
            },
            !usingWs
          );
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          for (const idx of eligibleIndices) {
            if (results[idx].reason === 'not_started') {
              results[idx] = { ok: false, reason: 'connection_failed' };
            }
          }
          finishSession(connectionOpened);
        }
      };

      controlDc.onopen = async () => {
        connectionOpened = true;
        clearTimeout(noAnswerTimer);
        clearTimeout(iceOpenTimer);

        // Mark oversized files clearly so caller handles them via Cloud
        files.forEach((f, idx) => {
          if (f.size > maxBytes) {
            results[idx] = { ok: false, reason: 'exceeds_in_memory_p2p_threshold' };
          }
        });

        let cursor = 0;
        const CHANNEL_CONCURRENCY = eligibleIndices.length > 1 ? 2 : 1;

        const runWorker = async (workerIdx: number) => {
          while (cursor < eligibleIndices.length && !settled) {
            const fileIdx = eligibleIndices[cursor++];
            const file = files[fileIdx];
            const dc =
              workerIdx === 0 && fileIdx === eligibleIndices[0]
                ? controlDc
                : pc.createDataChannel(`clsend-f-${fileIdx}`, { ordered: true });

            const res = await this.pumpFileOverChannel({
              pc,
              dc,
              file,
              fileIndex: fileIdx,
              transferSessionId,
              senderUid,
              senderName,
              senderDevice,
              isAborted: () => settled || pc.connectionState === 'failed',
              onProgress: (pct) => onFileProgress?.(fileIdx, pct),
            });

            results[fileIdx] = res;
            onFileComplete?.(fileIdx, res.ok, res.reason);
            if (dc !== controlDc) {
              try {
                dc.close();
              } catch {}
            }
          }
        };

        await Promise.all(Array.from({ length: CHANNEL_CONCURRENCY }, (_, wIdx) => runWorker(wIdx)));
        finishSession(true);
      };

      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          const sent = this.sendRaw(
            {
              type: 'p2p:offer',
              transferSessionId,
              toUid: targetUid,
              toDeviceId: targetDeviceId,
              sdp: pc.localDescription,
            },
            !usingWs
          );
          if (!sent) {
            for (const idx of eligibleIndices) {
              results[idx] = { ok: false, reason: 'ws_send_failed' };
            }
            finishSession(false);
          }
        })
        .catch(() => {
          for (const idx of eligibleIndices) {
            results[idx] = { ok: false, reason: 'offer_failed' };
          }
          finishSession(false);
        });
    });
  }

  async sendFileToPeer(params: {
    file: File;
    targetUid: string;
    targetDeviceId?: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    onProgress?: (pct: number) => void;
  }): Promise<{ ok: boolean; reason?: string; transferSessionId?: string }> {
    const batch = await this.sendFilesBatchToPeer({
      files: [params.file],
      targetUid: params.targetUid,
      targetDeviceId: params.targetDeviceId,
      senderUid: params.senderUid,
      senderName: params.senderName,
      senderDevice: params.senderDevice,
      onFileProgress: (_idx, pct) => params.onProgress?.(pct),
    });
    const first = batch.results[0] || { ok: false, reason: 'unknown' };
    return {
      ok: first.ok,
      reason: first.reason,
      transferSessionId: batch.transferSessionId,
    };
  }
}

export const clsendWebRtcClient = new WebRtcP2PClient();
