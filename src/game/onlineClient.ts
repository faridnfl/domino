import type {
  ClientToServerMessage,
  ServerToClientMessage,
} from './roomProtocol';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

interface OnlineClientHandlers {
  onStatus: (status: ConnectionStatus) => void;
  onMessage: (msg: ServerToClientMessage) => void;
}

export class OnlineGameClient {
  private ws: WebSocket | null = null;
  private handlers: OnlineClientHandlers;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private manualClose = false;
  private reconnectAttempts = 0;

  // Kept strictly in memory (never written to localStorage/sessionStorage)
  private activeRoomCode: string | null = null;
  private activeSessionToken: string | null = null;

  constructor(handlers: OnlineClientHandlers) {
    this.handlers = handlers;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  setSession(roomCode: string | null, sessionToken: string | null) {
    this.activeRoomCode = roomCode;
    this.activeSessionToken = sessionToken;
  }

  clearSession() {
    this.activeRoomCode = null;
    this.activeSessionToken = null;
  }

  private stopTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  connect(): Promise<void> {
    this.manualClose = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }

      this.handlers.onStatus(
        this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting'
      );

      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      let settled = false;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.handlers.onStatus('connected');

        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping' });
        }, 25000);

        if (this.activeRoomCode && this.activeSessionToken) {
          this.send({
            type: 'reconnect',
            roomCode: this.activeRoomCode,
            sessionToken: this.activeSessionToken,
          });
        }

        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerToClientMessage;
          if (msg.type === 'session_joined') {
            this.setSession(msg.roomCode, msg.sessionToken);
          } else if (msg.type === 'left_room') {
            this.clearSession();
          }
          this.handlers.onMessage(msg);
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Gagal terhubung ke server meja online.'));
        }
      };

      ws.onclose = () => {
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.ws = null;

        if (!this.manualClose && this.activeRoomCode && this.activeSessionToken) {
          this.scheduleReconnect();
        } else {
          this.handlers.onStatus('idle');
        }
      };
    });
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    const wait = Math.min(5000, 700 * this.reconnectAttempts);
    this.handlers.onStatus('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch(() => {
        this.scheduleReconnect();
      });
    }, wait);
  }

  async send(msg: ClientToServerMessage): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      await this.connect();
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect() {
    this.manualClose = true;
    this.clearSession();
    this.stopTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.handlers.onStatus('idle');
  }
}
