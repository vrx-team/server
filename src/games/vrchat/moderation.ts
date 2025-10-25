import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

export type ModerationType = 'block' | 'mute' | 'hideAvatar' | 'showAvatar' | 'interactOff' | 'muteChat';

export interface PlayerModeration {
  id?: number;
  type: ModerationType;
  sourceUserId: string; // Who applied the moderation
  targetUserId: string; // Who is being moderated
  sourceDisplayName?: string;
  targetDisplayName?: string;
  created: Date;
}

/**
 * VRChat Player Moderation Manager
 * Handles block, mute, hide avatar, etc.
 * Based on VRCX LocalPlayerModerations.cs
 */
export class VRChatModerationManager {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {}

  /**
   * Get VRChat AppData location based on platform
   */
  private getVRChatAppDataLocation(): string {
    const platform = os.platform();
    
    if (platform === 'win32') {
      return path.join(
        os.homedir(),
        'AppData',
        'LocalLow',
        'VRChat',
        'VRChat'
      );
    } else if (platform === 'darwin') {
      return path.join(
        os.homedir(),
        'Library',
        'Application Support',
        'VRChat',
        'VRChat'
      );
    } else {
      // Linux (Wine/Proton)
      return path.join(
        os.homedir(),
        '.steam',
        'steam',
        'steamapps',
        'compatdata',
        '438100',
        'pfx',
        'drive_c',
        'users',
        'steamuser',
        'AppData',
        'LocalLow',
        'VRChat',
        'VRChat'
      );
    }
  }

  /**
   * Get path to VRChat moderation file
   */
  private getModerationFilePath(currentUserId: string): string {
    const appData = this.getVRChatAppDataLocation();
    return path.join(appData, 'LocalPlayerModerations', `${currentUserId}-show-hide-user.vrcset`);
  }

  /**
   * Read VRChat moderation file
   * Returns map of userId -> moderation type (4 = hide, 5 = show)
   */
  public async readVRChatModerations(currentUserId: string): Promise<Map<string, number>> {
    const filePath = this.getModerationFilePath(currentUserId);
    const moderations = new Map<string, number>();

    try {
      const data = await fs.readFile(filePath, 'utf-8');
      const lines = data.split('\n');

      for (const line of lines) {
        const spaceIndex = line.indexOf(' ');
        if (spaceIndex <= 0) continue;

        const userId = line.substring(0, spaceIndex).trim();
        const typeStr = line.substring(line.length - 3);
        const type = parseInt(typeStr, 10);

        moderations.set(userId, type);
      }

      this.logger.debug(`Read ${moderations.size} moderations from VRChat file`);
    } catch (error) {
      // File doesn't exist or can't be read
      this.logger.debug(`VRChat moderation file not found: ${filePath}`);
    }

    return moderations;
  }

  /**
   * Write VRChat moderation file
   */
  public async writeVRChatModeration(currentUserId: string, targetUserId: string, type: number): Promise<boolean> {
    const filePath = this.getModerationFilePath(currentUserId);

    try {
      // Read existing moderations
      let lines: string[] = [];
      try {
        const data = await fs.readFile(filePath, 'utf-8');
        lines = data.split('\n').filter((l) => l.trim());
      } catch {
        // File doesn't exist yet, create directory
        await fs.mkdir(path.dirname(filePath), { recursive: true });
      }

      // Remove existing moderation for this user
      lines = lines.filter((line) => !line.startsWith(targetUserId));

      // Add new moderation if type is not 0
      if (type !== 0) {
        const entry = targetUserId.padEnd(64, ' ') + type.toString().padStart(3, '0');
        lines.push(entry);
      }

      // Write back
      await fs.writeFile(filePath, lines.join('\n'), 'utf-8');
      this.logger.info(`Updated VRChat moderation: ${targetUserId} -> ${type}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to write VRChat moderation: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Get all moderations from database
   */
  public async getAllModerations(): Promise<PlayerModeration[]> {
    const results = await this.storage.get('player_moderations', {});

    return (results as any[]).map((row) => ({
      id: row.id,
      type: row.type,
      sourceUserId: row.source_user_id,
      targetUserId: row.target_user_id,
      sourceDisplayName: row.source_display_name,
      targetDisplayName: row.target_display_name,
      created: new Date(row.created_at),
    }));
  }

  /**
   * Get moderations for a specific user
   */
  public async getUserModerations(userId: string): Promise<{
    isBlocked: boolean;
    isMuted: boolean;
    isHideAvatar: boolean;
    isInteractOff: boolean;
    isMuteChat: boolean;
  }> {
    const moderations = await this.storage.get('player_moderations', {
      target_user_id: userId,
    });

    const result = {
      isBlocked: false,
      isMuted: false,
      isHideAvatar: false,
      isInteractOff: false,
      isMuteChat: false,
    };

    for (const mod of moderations as any[]) {
      switch (mod.type) {
        case 'block':
          result.isBlocked = true;
          break;
        case 'mute':
          result.isMuted = true;
          break;
        case 'hideAvatar':
          result.isHideAvatar = true;
          break;
        case 'interactOff':
          result.isInteractOff = true;
          break;
        case 'muteChat':
          result.isMuteChat = true;
          break;
      }
    }

    return result;
  }

  /**
   * Add a moderation
   */
  public async addModeration(moderation: PlayerModeration): Promise<number> {
    this.logger.info(`Adding ${moderation.type} moderation: ${moderation.sourceUserId} -> ${moderation.targetUserId}`);

    // Check if already exists
    const existing = await this.storage.getOne('player_moderations', {
      type: moderation.type,
      source_user_id: moderation.sourceUserId,
      target_user_id: moderation.targetUserId,
    });

    if (existing) {
      return (existing as any).id;
    }

    const id = await this.storage.insert('player_moderations', {
      type: moderation.type,
      source_user_id: moderation.sourceUserId,
      target_user_id: moderation.targetUserId,
      source_display_name: moderation.sourceDisplayName || '',
      target_display_name: moderation.targetDisplayName || '',
      created_at: moderation.created?.toISOString() || new Date().toISOString(),
    });

    // Also write to VRChat file if it's hide/show avatar
    if (moderation.type === 'hideAvatar') {
      await this.writeVRChatModeration(moderation.sourceUserId, moderation.targetUserId, 4);
    } else if (moderation.type === 'showAvatar') {
      await this.writeVRChatModeration(moderation.sourceUserId, moderation.targetUserId, 5);
    }

    return id as number;
  }

  /**
   * Remove a moderation
   */
  public async removeModeration(type: ModerationType, sourceUserId: string, targetUserId: string): Promise<void> {
    this.logger.info(`Removing ${type} moderation: ${sourceUserId} -> ${targetUserId}`);

    await this.storage.delete('player_moderations', {
      type,
      source_user_id: sourceUserId,
      target_user_id: targetUserId,
    });

    // Also remove from VRChat file
    if (type === 'hideAvatar' || type === 'showAvatar') {
      await this.writeVRChatModeration(sourceUserId, targetUserId, 0);
    }
  }

  /**
   * Sync VRChat moderations file to database
   */
  public async syncFromVRChatFile(currentUserId: string): Promise<void> {
    const vrchatModerations = await this.readVRChatModerations(currentUserId);

    for (const [targetUserId, type] of vrchatModerations) {
      const moderationType: ModerationType = type === 4 ? 'hideAvatar' : 'showAvatar';

      await this.addModeration({
        type: moderationType,
        sourceUserId: currentUserId,
        targetUserId,
        created: new Date(),
      });
    }

    this.logger.info(`Synced ${vrchatModerations.size} moderations from VRChat file`);
  }
}
