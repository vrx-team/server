import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { VRChatLogWatcher } from './log-watcher.js';
import { VRChatAndroidLogWatcher } from './log-watcher-android.js';
import { VRChatAPI } from './api.js';
import { VRChatProcessMonitor } from './process-monitor.js';
import { VRChatFavoritesManager } from './favorites.js';
import { VRChatInstanceTracker } from './instance-tracker.js';
import { DiscordPresenceManager } from './discord-presence.js';
import os from 'os';

export class VRChatManager extends EventEmitter {
  private logger = Logger.getInstance();
  private pcLogWatcher: VRChatLogWatcher;
  private androidLogWatcher: VRChatAndroidLogWatcher | null = null;
  private api: VRChatAPI;
  private processMonitor: VRChatProcessMonitor;
  private favoritesManager: VRChatFavoritesManager;
  private instanceTracker: VRChatInstanceTracker;
  private discordPresence: DiscordPresenceManager;

  constructor(private storage: StorageManager) {
    super();
    this.pcLogWatcher = new VRChatLogWatcher(storage);
    
    // Enable Android log watcher if on Android or if explicitly enabled
    if (os.platform() === 'android' || process.env.ENABLE_ANDROID_LOG_WATCHER === 'true') {
      this.androidLogWatcher = new VRChatAndroidLogWatcher(storage);
    }
    
    this.api = new VRChatAPI(storage);
    this.processMonitor = new VRChatProcessMonitor();
    this.favoritesManager = new VRChatFavoritesManager(storage);
    this.instanceTracker = new VRChatInstanceTracker(storage);
    this.discordPresence = new DiscordPresenceManager();
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing VRChat manager...');

    // Forward PC log events
    this.pcLogWatcher.on('event', (event) => {
      this.emit('event', event);
      this.handleLogEvent(event);
    });
    await this.pcLogWatcher.start();

    // Start Android log watcher if available
    if (this.androidLogWatcher) {
      this.androidLogWatcher.on('event', (event) => {
        this.emit('event', event);
        this.handleLogEvent(event);
      });
      await this.androidLogWatcher.start();
    }

    // Start process monitor
    this.processMonitor.on('game-started', () => {
      this.logger.info('VRChat game started');
      this.emit('game-started');
    });
    this.processMonitor.on('game-stopped', () => {
      this.logger.info('VRChat game stopped');
      this.emit('game-stopped');
      // Clear instance on game stop
      this.instanceTracker.leaveInstance();
    });
    await this.processMonitor.start();

    // Initialize Discord presence
    if (process.env.DISCORD_PRESENCE_ENABLED === 'true') {
      await this.discordPresence.init();
    }

    this.logger.info('VRChat manager initialized');
  }

  /**
   * Handle log events for instance tracking and Discord presence
   */
  private handleLogEvent(event: any): void {
    // Track instance changes
    if (event.type === 'location_change' || event.type === 'destination_set') {
      const location = event.data.location;
      if (location) {
        this.instanceTracker.setInstance(location);
      }
    }

    // Track players
    if (event.type === 'player_joined') {
      this.instanceTracker.addPlayer(event.data.username);
    }

    if (event.type === 'player_left') {
      this.instanceTracker.removePlayer(event.data.username);
    }

    // Update Discord presence
    if (event.type === 'joined_room') {
      const instance = this.instanceTracker.getCurrentInstance();
      if (instance) {
        this.discordPresence.setInWorld(
          instance.worldId,
          instance.worldId,
          instance.instanceType,
          this.instanceTracker.getPlayerCount()
        );
      }
    }
  }

  public async shutdown(): Promise<void> {
    await this.pcLogWatcher.stop();
    if (this.androidLogWatcher) {
      await this.androidLogWatcher.stop();
    }
    this.processMonitor.stop();
    await this.discordPresence.shutdown();
    this.logger.info('VRChat manager shut down');
  }

  public getAPI(): VRChatAPI {
    return this.api;
  }

  public getPCLogWatcher(): VRChatLogWatcher {
    return this.pcLogWatcher;
  }

  public getAndroidLogWatcher(): VRChatAndroidLogWatcher | null {
    return this.androidLogWatcher;
  }

  public getProcessMonitor(): VRChatProcessMonitor {
    return this.processMonitor;
  }

  public getFavoritesManager(): VRChatFavoritesManager {
    return this.favoritesManager;
  }

  public getInstanceTracker(): VRChatInstanceTracker {
    return this.instanceTracker;
  }

  public getDiscordPresence(): DiscordPresenceManager {
    return this.discordPresence;
  }
}
