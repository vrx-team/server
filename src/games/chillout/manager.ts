import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { ChilloutVRLogWatcher } from './log-watcher.js';
import { ChilloutVRAPI } from './api.js';
import { ChilloutVRWebSocketManager } from './websocket.js';

export class ChilloutVRManager extends EventEmitter {
  private logger = Logger.getInstance();
  private logWatcher: ChilloutVRLogWatcher;
  private api: ChilloutVRAPI;
  private websocketManager: ChilloutVRWebSocketManager;

  constructor(private storage: StorageManager) {
    super();
    this.logWatcher = new ChilloutVRLogWatcher(storage);
    this.api = new ChilloutVRAPI(storage);
    this.websocketManager = new ChilloutVRWebSocketManager();
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing ChilloutVR manager...');
    
    // Forward log events
    this.logWatcher.on('event', (event) => this.emit('event', event));
    await this.logWatcher.start();

    // Forward WebSocket events
    this.websocketManager.on('connected', () => this.emit('websocket-connected'));
    this.websocketManager.on('online-friends', (data) => this.emit('online-friends', data));
    this.websocketManager.on('friend-requests', (data) => this.emit('friend-requests', data));
    this.websocketManager.on('invites', (data) => this.emit('invites', data));
    
    this.logger.info('ChilloutVR manager initialized');
  }

  public async shutdown(): Promise<void> {
    await this.logWatcher.stop();
    await this.websocketManager.disconnect();
    this.logger.info('ChilloutVR manager shut down');
  }

  public getLogWatcher(): ChilloutVRLogWatcher {
    return this.logWatcher;
  }

  public getAPI(): ChilloutVRAPI {
    return this.api;
  }

  public getWebSocketManager(): ChilloutVRWebSocketManager {
    return this.websocketManager;
  }
}
