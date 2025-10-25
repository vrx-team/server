import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';

export interface DiscordPresence {
  state?: string;
  details?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  largeImageKey?: string;
  largeImageText?: string;
  smallImageKey?: string;
  smallImageText?: string;
  partyId?: string;
  partySize?: number;
  partyMax?: number;
  matchSecret?: string;
  joinSecret?: string;
  spectateSecret?: string;
  buttons?: Array<{ label: string; url: string }>;
}

/**
 * Discord Rich Presence Manager for VRChat
 * Updates Discord presence based on VRChat activity
 */
export class DiscordPresenceManager extends EventEmitter {
  private logger = Logger.getInstance();
  private enabled = false;
  private currentPresence: DiscordPresence | null = null;
  private appId = '1049458977284849664'; // VRChat Discord App ID (would need custom one for VRX)
  private updateInterval: NodeJS.Timeout | null = null;

  constructor() {
    super();
  }

  public async init(): Promise<void> {
    this.logger.info('Initializing Discord Rich Presence...');

    // Check if Discord RPC is available
    // For Node.js, we'd need discord-rpc package
    this.logger.warn('Discord Rich Presence requires discord-rpc package - placeholder implementation');

    this.enabled = false; // Disabled until discord-rpc is installed
  }

  public async shutdown(): Promise<void> {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }

    await this.clearPresence();
    this.logger.info('Discord Rich Presence shut down');
  }

  /**
   * Update Discord presence with current VRChat status
   */
  public async updatePresence(presence: DiscordPresence): Promise<void> {
    if (!this.enabled) return;

    this.currentPresence = presence;
    this.logger.debug('Updating Discord presence:', presence);

    // TODO: Implement actual Discord RPC update when discord-rpc is installed
    this.emit('presence-updated', presence);
  }

  /**
   * Update presence for being in a world
   */
  public async setInWorld(worldName: string, worldId: string, instanceType: string, playerCount?: number, maxPlayers?: number): Promise<void> {
    const presence: DiscordPresence = {
      state: instanceType,
      details: `In ${worldName}`,
      startTimestamp: Date.now(),
      largeImageKey: worldId,
      largeImageText: worldName,
    };

    if (playerCount !== undefined && maxPlayers !== undefined) {
      presence.partySize = playerCount;
      presence.partyMax = maxPlayers;
    }

    // Add join button for public instances
    if (instanceType === 'public' || instanceType === 'friends+') {
      presence.buttons = [
        {
          label: 'Join Instance',
          url: `vrchat://launch?id=${worldId}`,
        },
      ];
    }

    await this.updatePresence(presence);
  }

  /**
   * Update presence for being in menu/home
   */
  public async setInMenu(): Promise<void> {
    const presence: DiscordPresence = {
      state: 'In Menu',
      details: 'Browsing worlds',
      startTimestamp: Date.now(),
      largeImageKey: 'vrchat_logo',
      largeImageText: 'VRChat',
    };

    await this.updatePresence(presence);
  }

  /**
   * Clear Discord presence
   */
  public async clearPresence(): Promise<void> {
    if (!this.enabled) return;

    this.currentPresence = null;
    this.logger.debug('Clearing Discord presence');

    // TODO: Implement actual Discord RPC clear when discord-rpc is installed
    this.emit('presence-cleared');
  }

  /**
   * Enable/disable Discord Rich Presence
   */
  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.logger.info(`Discord Rich Presence ${enabled ? 'enabled' : 'disabled'}`);

    if (!enabled) {
      this.clearPresence();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getCurrentPresence(): DiscordPresence | null {
    return this.currentPresence ? { ...this.currentPresence } : null;
  }
}
