import { EventEmitter } from 'events';
import { Server as NetServer, Socket } from 'net';
import { Logger } from '../core/logger.js';

export interface IPCMessage {
  type: string;
  game: string;
  data: Record<string, unknown>;
  timestamp: Date;
}

/**
 * IPC Manager for communication with game mods
 * Uses TCP sockets for inter-process communication
 */
export class IPCManager extends EventEmitter {
  private logger = Logger.getInstance();
  private server: NetServer | null = null;
  private clients = new Map<string, Socket>();
  private port: number;

  constructor() {
    super();
    this.port = parseInt(process.env.IPC_PORT || '9002', 10);
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing IPC manager...');

    this.server = new NetServer((socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      this.logger.info(`IPC client connected: ${clientId}`);

      this.clients.set(clientId, socket);

      // Handle incoming data
      socket.on('data', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          this.logger.error(`Failed to parse IPC message from ${clientId}:`, error);
        }
      });

      // Handle client disconnect
      socket.on('end', () => {
        this.logger.info(`IPC client disconnected: ${clientId}`);
        this.clients.delete(clientId);
      });

      socket.on('error', (error) => {
        this.logger.error(`IPC socket error for ${clientId}:`, error);
        this.clients.delete(clientId);
      });
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.listen(this.port, () => {
        this.logger.info(`IPC server listening on port ${this.port}`);
        resolve();
      });

      this.server!.on('error', (error) => {
        this.logger.error('IPC server error:', error);
        reject(error);
      });
    });
  }

  public async shutdown(): Promise<void> {
    this.logger.info('Shutting down IPC manager...');

    // Close all client connections
    for (const [clientId, socket] of this.clients) {
      socket.end();
      this.logger.debug(`Closed IPC client: ${clientId}`);
    }
    this.clients.clear();

    // Close server
    if (this.server) {
      await new Promise<void>((resolve) => {
        this.server!.close(() => {
          this.logger.info('IPC server closed');
          resolve();
        });
      });
      this.server = null;
    }
  }

  /**
   * Handle incoming IPC message
   */
  private handleMessage(clientId: string, message: any): void {
    this.logger.debug(`IPC message from ${clientId}:`, message);

    const ipcMessage: IPCMessage = {
      type: message.type || 'unknown',
      game: message.game || 'unknown',
      data: message.data || {},
      timestamp: new Date(),
    };

    this.emit('message', ipcMessage);

    // Emit specific event for message type
    this.emit(`message:${ipcMessage.type}`, ipcMessage);
  }

  /**
   * Send message to a specific client
   */
  public sendToClient(clientId: string, message: Record<string, unknown>): void {
    const socket = this.clients.get(clientId);
    if (!socket) {
      this.logger.warn(`IPC client not found: ${clientId}`);
      return;
    }

    try {
      socket.write(JSON.stringify(message) + '\n');
    } catch (error) {
      this.logger.error(`Failed to send IPC message to ${clientId}:`, error);
    }
  }

  /**
   * Broadcast message to all connected clients
   */
  public broadcast(message: Record<string, unknown>): void {
    const data = JSON.stringify(message) + '\n';

    for (const [clientId, socket] of this.clients) {
      try {
        socket.write(data);
      } catch (error) {
        this.logger.error(`Failed to broadcast to ${clientId}:`, error);
      }
    }
  }

  /**
   * Get all connected client IDs
   */
  public getClients(): string[] {
    return Array.from(this.clients.keys());
  }

  /**
   * Check if a client is connected
   */
  public isClientConnected(clientId: string): boolean {
    return this.clients.has(clientId);
  }
}
