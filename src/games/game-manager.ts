import { EventEmitter } from 'events';
import { Logger } from '../core/logger.js';
import { StorageManager } from '../storage/storage-manager.js';
import { VRChatManager } from './vrchat/manager.js';
import { ChilloutVRManager } from './chillout/manager.js';

export interface GameEvent {
  game: string;
  platform: string;
  type: string;
  data: Record<string, unknown>;
  timestamp: Date;
}

export class GameManager extends EventEmitter {
  private logger = Logger.getInstance();
  private vrChatManager: VRChatManager;
  private chilloutVRManager: ChilloutVRManager;

  constructor(private storage: StorageManager) {
    super();
    this.vrChatManager = new VRChatManager(storage);
    this.chilloutVRManager = new ChilloutVRManager(storage);
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing game managers...');

    // Set up event forwarding
    this.vrChatManager.on('event', (event) => this.emit('event', event));
    this.chilloutVRManager.on('event', (event) => this.emit('event', event));

    await this.vrChatManager.init();
    await this.chilloutVRManager.init();

    this.logger.info('Game managers initialized');
  }

  public async shutdown(): Promise<void> {
    this.logger.info('Shutting down game managers...');

    await this.vrChatManager.shutdown();
    await this.chilloutVRManager.shutdown();

    this.logger.info('Game managers shut down');
  }

  public getVRChatManager(): VRChatManager {
    return this.vrChatManager;
  }

  public getChilloutVRManager(): ChilloutVRManager {
    return this.chilloutVRManager;
  }
}
