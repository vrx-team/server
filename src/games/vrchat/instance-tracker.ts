import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';

export interface InstanceInfo {
  location: string;
  worldId: string;
  instanceId: string;
  instanceType: string; // public, friends+, friends, invite+, invite
  region?: string;
  nonce?: string;
  ownerId?: string;
  playerCount?: number;
  maxPlayers?: number;
  joinedAt: Date;
}

export interface PlayerInInstance {
  userId?: string;
  username: string;
  displayName?: string;
  joinedAt: Date;
  leftAt?: Date;
}

/**
 * VRChat Instance Tracker
 * Tracks current instance and players in it
 */
export class VRChatInstanceTracker extends EventEmitter {
  private logger = Logger.getInstance();
  private currentInstance: InstanceInfo | null = null;
  private playersInInstance = new Map<string, PlayerInInstance>();

  constructor(private storage: StorageManager) {
    super();
  }

  /**
   * Parse VRChat location string
   * Format: wrld_xxx:instance~region(type)~nonce(xxx)~owner(usr_xxx)
   */
  public parseLocation(location: string): InstanceInfo | null {
    try {
      // Extract world ID
      const worldMatch = location.match(/^(wrld_[a-f0-9-]+)/);
      if (!worldMatch) return null;

      const worldId = worldMatch[1];
      
      // Extract instance ID (everything after the colon)
      const instanceMatch = location.match(/^wrld_[a-f0-9-]+:(.+)/);
      const instanceId = instanceMatch ? instanceMatch[1] : 'offline';

      // Extract instance type
      let instanceType = 'public';
      const typeMatch = location.match(/~(\w+)\(/);
      if (typeMatch) {
        instanceType = typeMatch[1];
      }

      // Extract region
      let region: string | undefined;
      const regionMatch = location.match(/:([^~]+)~/);
      if (regionMatch) {
        region = regionMatch[1];
      }

      // Extract nonce
      let nonce: string | undefined;
      const nonceMatch = location.match(/~nonce\(([^)]+)\)/);
      if (nonceMatch) {
        nonce = nonceMatch[1];
      }

      // Extract owner
      let ownerId: string | undefined;
      const ownerMatch = location.match(/~owner\((usr_[a-f0-9-]+)\)/);
      if (ownerMatch) {
        ownerId = ownerMatch[1];
      }

      return {
        location,
        worldId,
        instanceId,
        instanceType,
        region,
        nonce,
        ownerId,
        joinedAt: new Date(),
      };
    } catch (error) {
      this.logger.error(`Failed to parse location: ${location}`, error);
      return null;
    }
  }

  /**
   * Set current instance
   */
  public async setInstance(location: string): Promise<void> {
    const instanceInfo = this.parseLocation(location);
    
    if (!instanceInfo) {
      this.logger.warn(`Invalid location format: ${location}`);
      return;
    }

    // Clear previous instance
    if (this.currentInstance) {
      await this.leaveInstance();
    }

    this.currentInstance = instanceInfo;
    this.playersInInstance.clear();

    this.logger.info(`Joined instance: ${instanceInfo.worldId} (${instanceInfo.instanceType})`);

    // Store session
    await this.storage.insert('sessions', {
      game: 'vrchat',
      world_id: instanceInfo.worldId,
      instance_id: instanceInfo.instanceId,
      location: instanceInfo.location,
      joined_at: instanceInfo.joinedAt.toISOString(),
    });

    this.emit('instance-joined', instanceInfo);
  }

  /**
   * Leave current instance
   */
  public async leaveInstance(): Promise<void> {
    if (!this.currentInstance) return;

    const duration = Math.floor((Date.now() - this.currentInstance.joinedAt.getTime()) / 1000);

    this.logger.info(`Left instance: ${this.currentInstance.worldId} (Duration: ${duration}s)`);

    // Update session with left_at and duration
    // Find the session first, then update it
    const sessions = await this.storage.get('sessions', {
      location: this.currentInstance.location,
    });

    if (sessions && (sessions as any[]).length > 0) {
      const session = (sessions as any[])[0];
      await this.storage.update(
        'sessions',
        { id: session.id },
        {
          left_at: new Date().toISOString(),
          duration_seconds: duration,
        }
      );
    }

    this.emit('instance-left', {
      instance: this.currentInstance,
      duration,
      players: Array.from(this.playersInInstance.values()),
    });

    this.currentInstance = null;
    this.playersInInstance.clear();
  }

  /**
   * Add player to current instance
   */
  public addPlayer(username: string, userId?: string, displayName?: string): void {
    if (!this.currentInstance) return;

    const player: PlayerInInstance = {
      userId,
      username,
      displayName,
      joinedAt: new Date(),
    };

    this.playersInInstance.set(username, player);
    this.logger.debug(`Player joined instance: ${username}`);

    this.emit('player-joined', player);
  }

  /**
   * Remove player from current instance
   */
  public removePlayer(username: string): void {
    const player = this.playersInInstance.get(username);
    if (!player) return;

    player.leftAt = new Date();
    this.playersInInstance.delete(username);

    this.logger.debug(`Player left instance: ${username}`);
    this.emit('player-left', player);
  }

  /**
   * Get current instance info
   */
  public getCurrentInstance(): InstanceInfo | null {
    return this.currentInstance ? { ...this.currentInstance } : null;
  }

  /**
   * Get players in current instance
   */
  public getPlayersInInstance(): PlayerInInstance[] {
    return Array.from(this.playersInInstance.values());
  }

  /**
   * Get player count
   */
  public getPlayerCount(): number {
    return this.playersInInstance.size;
  }

  /**
   * Get time in current instance
   */
  public getTimeInInstance(): number {
    if (!this.currentInstance) return 0;
    return Math.floor((Date.now() - this.currentInstance.joinedAt.getTime()) / 1000);
  }

  /**
   * Get instance history
   */
  public async getInstanceHistory(limit = 50): Promise<any[]> {
    // Use get() instead of query() for simpler retrieval
    const sessions = await this.storage.get('sessions', { game: 'vrchat' });
    return (sessions as any[])
      .sort((a, b) => new Date(b.joined_at).getTime() - new Date(a.joined_at).getTime())
      .slice(0, limit);
  }

  /**
   * Get statistics for a world
   */
  public async getWorldStats(worldId: string): Promise<{
    visitCount: number;
    totalTimeSeconds: number;
    lastVisit: Date | null;
  }> {
    const sessions = await this.storage.get('sessions', { world_id: worldId });

    if (!sessions || (sessions as any[]).length === 0) {
      return {
        visitCount: 0,
        totalTimeSeconds: 0,
        lastVisit: null,
      };
    }

    const count = (sessions as any[]).length;
    const totalTime = (sessions as any[]).reduce(
      (sum, s) => sum + (s.duration_seconds || 0),
      0
    );
    const lastVisit = (sessions as any[]).reduce((latest, s) => {
      const joinedAt = new Date(s.joined_at);
      return joinedAt > latest ? joinedAt : latest;
    }, new Date(0));

    return {
      visitCount: count,
      totalTimeSeconds: totalTime,
      lastVisit: lastVisit.getTime() > 0 ? lastVisit : null,
    };
  }
}
