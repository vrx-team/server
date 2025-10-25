import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';
import WebSocket from 'ws';

export interface ChilloutVRWSConfig {
  username: string;
  accessKey: string;
}

export enum ChilloutVRWSEvent {
  MENU_POPUP = 0,
  HUD_MESSAGE = 1,
  ONLINE_FRIENDS = 10,
  FRIEND_LIST_UPDATED = 11,
  INVITES = 15,
  REQUEST_INVITES = 20,
  FRIEND_REQUESTS = 25,
  MATURE_CONTENT_UPDATE = 30,
  GROUP_INVITE = 50,
}

/**
 * ChilloutVR WebSocket Manager
 * Real-time updates from ChilloutVR
 * Based on CVRX api_cvr_ws.js
 */
export class ChilloutVRWebSocketManager extends EventEmitter {
  private logger = Logger.getInstance();
  private ws: WebSocket | null = null;
  private url = 'wss://api.chilloutvr.net/1/users/ws';
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private username: string | null = null;
  private accessKey: string | null = null;

  constructor() {
    super();
  }

  /**
   * Connect to ChilloutVR WebSocket
   */
  public async connect(config: ChilloutVRWSConfig): Promise<void> {
    this.username = config.username;
    this.accessKey = config.accessKey;

    this.logger.info(`Connecting to ChilloutVR WebSocket for user: ${this.username}`);

    try {
      this.ws = new WebSocket(this.url, {
        headers: {
          'User-Agent': 'VRX/0.1.0',
          'username': this.username,
          'accessKey': this.accessKey,
        },
      });

      this.ws.on('open', () => {
        this.logger.info('ChilloutVR WebSocket connected');
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.emit('connected');
      });

      this.ws.on('message', (data) => {
        this.handleMessage(data.toString());
      });

      this.ws.on('close', (code, reason) => {
        this.logger.warn(`ChilloutVR WebSocket closed: ${code} - ${reason}`);
        this.stopHeartbeat();
        this.emit('disconnected', { code, reason: reason.toString() });
        this.attemptReconnect();
      });

      this.ws.on('error', (error) => {
        this.logger.error(`ChilloutVR WebSocket error: ${error.message}`);
        this.emit('error', error);
      });

      this.ws.on('pong', () => {
        this.logger.debug('ChilloutVR WebSocket pong received');
      });
    } catch (error) {
      this.logger.error(`Failed to connect to ChilloutVR WebSocket: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Disconnect from WebSocket
   */
  public async disconnect(): Promise<void> {
    this.logger.info('Disconnecting from ChilloutVR WebSocket');

    this.stopHeartbeat();
    this.reconnectAttempts = this.maxReconnectAttempts; // Prevent reconnection

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * Handle incoming message
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data);

      this.logger.debug(`ChilloutVR WS message: ${message.type || 'unknown'}`);

      // Parse message type
      const eventType = message.type as ChilloutVRWSEvent;

      switch (eventType) {
        case ChilloutVRWSEvent.ONLINE_FRIENDS:
          this.emit('online-friends', message.data);
          break;

        case ChilloutVRWSEvent.FRIEND_LIST_UPDATED:
          this.emit('friend-list-updated', message.data);
          break;

        case ChilloutVRWSEvent.INVITES:
          this.emit('invites', message.data);
          break;

        case ChilloutVRWSEvent.REQUEST_INVITES:
          this.emit('request-invites', message.data);
          break;

        case ChilloutVRWSEvent.FRIEND_REQUESTS:
          this.emit('friend-requests', message.data);
          break;

        case ChilloutVRWSEvent.GROUP_INVITE:
          this.emit('group-invite', message.data);
          break;

        case ChilloutVRWSEvent.MENU_POPUP:
          this.emit('menu-popup', message.data);
          break;

        case ChilloutVRWSEvent.HUD_MESSAGE:
          this.emit('hud-message', message.data);
          break;

        default:
          this.logger.debug(`Unknown ChilloutVR WS event: ${eventType}`);
          this.emit('message', message);
      }
    } catch (error) {
      this.logger.error(`Failed to parse ChilloutVR WS message: ${(error as Error).message}`);
    }
  }

  /**
   * Start heartbeat
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.ping();
      }
    }, 60000); // 60 seconds
  }

  /**
   * Stop heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Attempt to reconnect
   */
  private async attemptReconnect(): Promise<void> {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.error('Max reconnection attempts reached. Giving up.');
      this.emit('reconnect-failed');
      return;
    }

    if (!this.username || !this.accessKey) {
      this.logger.error('Cannot reconnect: missing credentials');
      return;
    }

    this.reconnectAttempts++;
    this.logger.info(`Reconnecting to ChilloutVR WebSocket (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

    // Wait a bit before reconnecting
    await new Promise((resolve) => setTimeout(resolve, 5000 * this.reconnectAttempts));

    try {
      await this.connect({ username: this.username, accessKey: this.accessKey });
    } catch (error) {
      this.logger.error(`Reconnection failed: ${(error as Error).message}`);
    }
  }

  /**
   * Check if connected
   */
  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}
