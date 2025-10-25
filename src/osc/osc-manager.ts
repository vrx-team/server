import { EventEmitter } from 'events';
import * as osc from 'node-osc';
import { Logger } from '../core/logger.js';

export interface OSCMessage {
  address: string;
  args: any[];
}

export class OSCManager extends EventEmitter {
  private logger = Logger.getInstance();
  private server: osc.Server | null = null;
  private client: osc.Client | null = null;
  private receivePort: number;
  private sendPort: number;
  private sendHost: string;
  private routerMode: boolean;
  private routers: osc.Client[] = [];

  constructor() {
    super();
    this.receivePort = parseInt(process.env.OSC_RECEIVE_PORT || '9001', 10);
    this.sendPort = parseInt(process.env.OSC_SEND_PORT || '9000', 10);
    this.sendHost = process.env.OSC_SEND_HOST || '127.0.0.1';
    this.routerMode = process.env.OSC_ROUTER_MODE === 'true';
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing OSC manager...');

    // Create OSC server to receive messages
    this.server = new osc.Server(this.receivePort, '0.0.0.0');

    this.server.on('message', (msg: any[]) => {
      const address = msg[0] as string;
      const args = msg.slice(1);

      this.logger.debug(`OSC received: ${address}`, args);

      const message: OSCMessage = { address, args };
      this.emit('message', message);

      // If in router mode, forward to all routers
      if (this.routerMode) {
        this.forwardToRouters(address, ...args);
      }
    });

    this.server.on('error', (error: Error) => {
      this.logger.error('OSC server error:', error);
    });

    // Create OSC client to send messages
    this.client = new osc.Client(this.sendHost, this.sendPort);

    this.logger.info(`OSC server listening on port ${this.receivePort}`);
    this.logger.info(`OSC client sending to ${this.sendHost}:${this.sendPort}`);

    if (this.routerMode) {
      this.logger.info('OSC router mode enabled');
    }
  }

  public async shutdown(): Promise<void> {
    if (this.server) {
      this.server.close();
      this.server = null;
      this.logger.info('OSC server closed');
    }

    if (this.client) {
      this.client.close();
      this.client = null;
      this.logger.info('OSC client closed');
    }

    for (const router of this.routers) {
      router.close();
    }
    this.routers = [];
  }

  /**
   * Send an OSC message
   */
  public async send(address: string, ...args: any[]): Promise<void> {
    if (!this.client) {
      throw new Error('OSC client not initialized');
    }

    this.logger.debug(`OSC sending: ${address}`, args);
    this.client.send(address, ...args);
  }

  /**
   * Add a router endpoint (for router mode)
   */
  public addRouter(host: string, port: number): void {
    if (!this.routerMode) {
      this.logger.warn('Cannot add router: router mode is disabled');
      return;
    }

    const router = new osc.Client(host, port);
    this.routers.push(router);
    this.logger.info(`Added OSC router: ${host}:${port}`);
  }

  /**
   * Remove a router endpoint
   */
  public removeRouter(host: string, port: number): void {
    const index = this.routers.findIndex((r) => {
      // This is a simplified check - you may need to store host/port separately
      return true; // TODO: Implement proper matching
    });

    if (index >= 0) {
      this.routers[index].close();
      this.routers.splice(index, 1);
      this.logger.info(`Removed OSC router: ${host}:${port}`);
    }
  }

  /**
   * Forward message to all router endpoints
   */
  private forwardToRouters(address: string, ...args: any[]): void {
    for (const router of this.routers) {
      try {
        router.send(address, ...args);
      } catch (error) {
        this.logger.error(`Failed to forward to router: ${(error as Error).message}`);
      }
    }
  }

  /**
   * Send VRChat avatar parameter
   */
  public sendAvatarParameter(parameter: string, value: number | boolean | string): void {
    const address = `/avatar/parameters/${parameter}`;
    this.send(address, value).catch((error) => {
      this.logger.error(`Failed to send avatar parameter: ${error.message}`);
    });
  }

  /**
   * Send VRChat chatbox message
   */
  public sendChatbox(message: string, direct = true, complete = true): void {
    this.send('/chatbox/input', message, direct, complete).catch((error) => {
      this.logger.error(`Failed to send chatbox message: ${error.message}`);
    });
  }
}
