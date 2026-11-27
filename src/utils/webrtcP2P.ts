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

const CHUNK_SIZE = 64 * 1024; // 64 KB WebRTC-safe SCTP chunk
const HIGH_WATER_MARK = 1024 * 1024; // 1 MB backpressure threshold
const LOW_WATER_MARK = 256 * 1024;

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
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

class WebRtcP2PClient {
  private ws: WebSocket | null = null;
  private uid = '';
  private deviceId = '';
  private displayName = '';
  private deviceName = '';
  private reconnectTimer: any = null;
  private reconnectDelayMs = 1500;
  private intentionalClose = false;

  private checkResolvers = new Map<string, (online: boolean) => void>();
  private incomingSessions = new Map<
    string,
    {
      pc: RTCPeerConnection;
      meta: any;
      chunks: ArrayBuffer[];
      receivedBytes: number;
      senderUid: string;
      senderDeviceId: string;
    }
  >();
  private outgoingHandlers = new Map<string, (msg: any) => void>();
  private receiveListeners = new Set<P2PReceiveListener>();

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
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
  }

  onFileReceived(cb: P2PReceiveListener): () => void {
    this.receiveListeners.add(cb);
    return () => this.receiveListeners.delete(cb);
  }

  private openSocket() {
    if (typeof window === 'undefined' || this.intentionalClose || !this.uid) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/signaling`;

    try {
      const sock = new WebSocket(wsUrl);
      this.ws = sock;

      sock.onopen = () => {
        this.reconnectDelayMs = 1500;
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
          this.scheduleReconnect();
        }
      };

      sock.onerror = () => {
        // Closed handler handles reconnect cleanly
      };
    } catch {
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

  private sendRaw(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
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
        void sess.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      }
    } else if (type === 'p2p:cancel' && sid) {
      const sess = this.incomingSessions.get(sid);
      if (sess) {
        try { sess.pc.close(); } catch {}
        this.incomingSessions.delete(sid);
      }
    }
  }

  private async handleIncomingOffer(msg: any) {
    const sid = String(msg.transferSessionId);
    const senderUid = String(msg.fromUid || '');
    const senderDeviceId = String(msg.fromDeviceId || '');

    if (!allowIncomingFromPeer(senderUid)) {
      this.sendRaw({
        type: 'p2p:cancel',
        transferSessionId: sid,
        toUid: senderUid,
        toDeviceId: senderDeviceId,
        reason: 'blocked_or_rate_limited',
      });
      return;
    }

    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    const session = {
      pc,
      meta: null as any,
      chunks: [] as ArrayBuffer[],
      receivedBytes: 0,
      senderUid,
      senderDeviceId,
    };
    this.incomingSessions.set(sid, session);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendRaw({
          type: 'p2p:ice',
          transferSessionId: sid,
          toUid: senderUid,
          toDeviceId: senderDeviceId,
          candidate: ev.candidate,
        });
      }
    };

    pc.ondatachannel = (ev) => {
      const dc = ev.channel;
      dc.binaryType = 'arraybuffer';

      dc.onmessage = (msgEv) => {
        if (typeof msgEv.data === 'string') {
          try {
            const ctrl = JSON.parse(msgEv.data);
            if (ctrl.kind === 'meta') {
              const sec = inspectFileSecurity({
                name: String(ctrl.fileName || ''),
                size: Number(ctrl.fileSize || 0),
                type: String(ctrl.fileType || ''),
              });
              if (!sec.isSafe) {
                try { dc.close(); } catch {}
                try { pc.close(); } catch {}
                this.incomingSessions.delete(sid);
                return;
              }
              session.meta = { ...ctrl, fileName: sec.sanitizedName };
              session.chunks = [];
              session.receivedBytes = 0;
            } else if (ctrl.kind === 'eof' && session.meta) {
              const mime = session.meta.fileType || 'application/octet-stream';
              const blob = new Blob(session.chunks, { type: mime });
              session.chunks = [];
              const blobUrl = URL.createObjectURL(blob);
              const receivedItem: P2PReceivedFile = {
                id: sid,
                senderUid,
                senderDeviceId,
                senderName: String(session.meta.senderName || 'Peer'),
                senderDevice: String(session.meta.senderDevice || 'WebRTC'),
                fileName: String(session.meta.fileName || 'clsend-p2p-file'),
                fileSize: Number(session.meta.fileSize || blob.size),
                fileType: mime,
                blob,
                blobUrl,
                receivedAt: new Date().toISOString(),
              };

              try {
                dc.send(JSON.stringify({ kind: 'ack', transferSessionId: sid, bytes: blob.size }));
              } catch {}

              if (blob.size <= 25 * 1024 * 1024) {
                storeFileBlobLocally(sid, blob).catch(() => {});
              }

              this.receiveListeners.forEach((cb) => {
                try { cb(receivedItem); } catch {}
              });
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('clsend:p2p-received', { detail: receivedItem }));
              }

              setTimeout(() => {
                try { pc.close(); } catch {}
                this.incomingSessions.delete(sid);
              }, 800);
            }
          } catch {}
          return;
        }

        if (msgEv.data instanceof ArrayBuffer) {
          session.chunks.push(msgEv.data);
          session.receivedBytes += msgEv.data.byteLength;
        } else if (msgEv.data instanceof Blob) {
          void msgEv.data.arrayBuffer().then((ab) => {
            session.chunks.push(ab);
            session.receivedBytes += ab.byteLength;
          });
        }
      };

      dc.onerror = () => {
        this.incomingSessions.delete(sid);
        try { pc.close(); } catch {}
      };
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendRaw({
        type: 'p2p:answer',
        transferSessionId: sid,
        toUid: senderUid,
        toDeviceId: senderDeviceId,
        sdp: pc.localDescription,
      });
    } catch {
      this.incomingSessions.delete(sid);
      try { pc.close(); } catch {}
    }
  }

  async checkPeerOnline(targetUid: string, targetDeviceId?: string, timeoutMs = 450): Promise<boolean> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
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

  async sendFileToPeer(params: {
    file: File;
    targetUid: string;
    targetDeviceId?: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    onProgress?: (pct: number) => void;
  }): Promise<{ ok: boolean; reason?: string; transferSessionId?: string }> {
    const { file, targetUid, targetDeviceId, senderUid, senderName, senderDevice, onProgress } = params;
    if (typeof RTCPeerConnection === 'undefined') {
      return { ok: false, reason: 'webrtc_unsupported' };
    }
    // For ultra-huge files (> 350MB) prefer Cloud/SavePicker streaming unless desktop can buffer cleanly
    if (file.size > 350 * 1024 * 1024) {
      return { ok: false, reason: 'exceeds_in_memory_p2p_threshold' };
    }

    const online = await this.checkPeerOnline(targetUid, targetDeviceId);
    if (!online) {
      return { ok: false, reason: 'peer_offline' };
    }

    const transferSessionId = `p2p_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    const dc = pc.createDataChannel('clsend-file', { ordered: true });
    dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = LOW_WATER_MARK;

    return await new Promise((resolve) => {
      let settled = false;
      let ackTimer: any = null;

      const cleanup = () => {
        this.outgoingHandlers.delete(transferSessionId);
        if (ackTimer) clearTimeout(ackTimer);
        try { pc.close(); } catch {}
      };

      const finish = (res: { ok: boolean; reason?: string; transferSessionId?: string }) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(res);
      };

      const handshakeTimer = setTimeout(() => {
        this.sendRaw({
          type: 'p2p:cancel',
          transferSessionId,
          toUid: targetUid,
          toDeviceId: targetDeviceId,
        });
        finish({ ok: false, reason: 'handshake_timeout' });
      }, 6500);

      this.outgoingHandlers.set(transferSessionId, (msg) => {
        const type = String(msg.type || '');
        if (type === 'p2p:answer' && msg.sdp) {
          void pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {
            clearTimeout(handshakeTimer);
            finish({ ok: false, reason: 'answer_error' });
          });
        } else if (type === 'p2p:ice' && msg.candidate) {
          void pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else if (type === 'p2p:peer_offline' || type === 'p2p:decline') {
          clearTimeout(handshakeTimer);
          finish({ ok: false, reason: type });
        }
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendRaw({
            type: 'p2p:ice',
            transferSessionId,
            toUid: targetUid,
            toDeviceId: targetDeviceId,
            candidate: ev.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          clearTimeout(handshakeTimer);
          finish({ ok: false, reason: 'connection_failed' });
        }
      };

      dc.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          try {
            const ctrl = JSON.parse(ev.data);
            if (ctrl.kind === 'ack') {
              onProgress?.(100);
              finish({ ok: true, transferSessionId });
            }
          } catch {}
        }
      };

      dc.onopen = async () => {
        clearTimeout(handshakeTimer);
        onProgress?.(5);
        try {
          dc.send(
            JSON.stringify({
              kind: 'meta',
              transferSessionId,
              fileName: file.name,
              fileSize: file.size,
              fileType: file.type || 'application/octet-stream',
              senderUid,
              senderName,
              senderDevice,
            })
          );

          let offset = 0;
          while (offset < file.size && !settled) {
            if (dc.readyState !== 'open') {
              finish({ ok: false, reason: 'channel_closed' });
              return;
            }
            if (dc.bufferedAmount > HIGH_WATER_MARK) {
              await new Promise<void>((resLow) => {
                const onLow = () => {
                  dc.removeEventListener('bufferedamountlow', onLow);
                  resLow();
                };
                dc.addEventListener('bufferedamountlow', onLow);
                setTimeout(() => {
                  dc.removeEventListener('bufferedamountlow', onLow);
                  resLow();
                }, 150);
              });
            }
            const end = Math.min(file.size, offset + CHUNK_SIZE);
            const sliceBuf = await file.slice(offset, end).arrayBuffer();
            dc.send(sliceBuf);
            offset = end;
            onProgress?.(Math.min(98, 5 + Math.round((offset / Math.max(1, file.size)) * 93)));
          }

          dc.send(JSON.stringify({ kind: 'eof', transferSessionId }));
          ackTimer = setTimeout(() => {
            finish({ ok: false, reason: 'ack_timeout' });
          }, 10000);
        } catch {
          finish({ ok: false, reason: 'send_stream_error' });
        }
      };

      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          const sent = this.sendRaw({
            type: 'p2p:offer',
            transferSessionId,
            toUid: targetUid,
            toDeviceId: targetDeviceId,
            sdp: pc.localDescription,
          });
          if (!sent) {
            clearTimeout(handshakeTimer);
            finish({ ok: false, reason: 'ws_send_failed' });
          }
        })
        .catch(() => {
          clearTimeout(handshakeTimer);
          finish({ ok: false, reason: 'offer_failed' });
        });
    });
  }
}

export const clsendWebRtcClient = new WebRtcP2PClient();
