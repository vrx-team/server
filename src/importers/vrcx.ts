import Database from 'better-sqlite3';
import { StorageManager } from '../storage/storage-manager.js';
import { Logger } from '../core/logger.js';
import fs from 'fs/promises';
import path from 'path';

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: number;
  details: {
    users: number;
    friends: number;
    worlds: number;
    avatars: number;
    logs: number;
  };
}

export class VRCXImporter {
  private logger = Logger.getInstance();
  private storage: StorageManager;

  constructor() {
    this.storage = new StorageManager();
  }

  /**
   * Import from a VRCX database file
   */
  public async importFromFile(filePath: string): Promise<ImportResult> {
    this.logger.info(`Importing VRCX database from: ${filePath}`);

    const db = new Database(filePath, { readonly: true });

    try {
      return await this.performImport(db);
    } finally {
      db.close();
    }
  }

  /**
   * Import from base64 encoded database
   */
  public async importFromBase64(base64Data: string): Promise<ImportResult> {
    // Decode base64 and save to temporary file
    const buffer = Buffer.from(base64Data, 'base64');
    const tempPath = path.join(process.cwd(), 'temp', `vrcx-import-${Date.now()}.db`);

    await fs.mkdir(path.dirname(tempPath), { recursive: true });
    await fs.writeFile(tempPath, buffer);

    try {
      return await this.importFromFile(tempPath);
    } finally {
      // Clean up temp file
      await fs.unlink(tempPath).catch(() => {});
    }
  }

  /**
   * Perform the actual import
   */
  private async performImport(db: Database.Database): Promise<ImportResult> {
    const result: ImportResult = {
      imported: 0,
      skipped: 0,
      errors: 0,
      details: {
        users: 0,
        friends: 0,
        worlds: 0,
        avatars: 0,
        logs: 0,
      },
    };

    await this.storage.init();

    try {
      // Import users
      this.logger.info('Importing users...');
      const users = db.prepare('SELECT * FROM users').all() as any[];
      for (const user of users) {
        try {
          await this.storage.insert('users', {
            id: user.id,
            username: user.username || user.name,
            display_name: user.displayName || user.display_name,
            bio: user.bio,
            status: user.status,
            status_description: user.statusDescription || user.status_description,
            avatar_id: user.currentAvatarId || user.avatar_id,
            avatar_thumbnail_url: user.currentAvatarThumbnailImageUrl || user.avatar_thumbnail_url,
            user_icon: user.userIcon || user.user_icon,
            profile_pic_override: user.profilePicOverride || user.profile_pic_override,
            tags: JSON.stringify(user.tags ? JSON.parse(user.tags) : []),
            last_platform: user.last_platform,
            is_friend: user.isFriend || user.is_friend || 0,
            trust_level: user.trustLevel || user.trust_level,
          });
          result.details.users++;
          result.imported++;
        } catch (error) {
          result.errors++;
          this.logger.error(`Failed to import user ${user.id}:`, error);
        }
      }

      // Import friendships
      this.logger.info('Importing friendships...');
      try {
        const friendships = db.prepare('SELECT * FROM friends').all() as any[];
        for (const friendship of friendships) {
          try {
            await this.storage.insert('friendships', {
              user_id: friendship.userId || friendship.user_id,
              friend_since: friendship.friendSince || friendship.friend_since,
              notes: friendship.notes,
            });
            result.details.friends++;
            result.imported++;
          } catch (error) {
            result.errors++;
          }
        }
      } catch (error) {
        this.logger.warn('Friends table not found or error importing');
      }

      // Import worlds
      this.logger.info('Importing worlds...');
      try {
        const worlds = db.prepare('SELECT * FROM worlds').all() as any[];
        for (const world of worlds) {
          try {
            await this.storage.insert('worlds', {
              id: world.id,
              name: world.name,
              description: world.description,
              author_id: world.authorId || world.author_id,
              author_name: world.authorName || world.author_name,
              capacity: world.capacity,
              image_url: world.imageUrl || world.image_url,
              thumbnail_url: world.thumbnailImageUrl || world.thumbnail_url,
              release_status: world.releaseStatus || world.release_status,
              tags: JSON.stringify(world.tags ? JSON.parse(world.tags) : []),
            });
            result.details.worlds++;
            result.imported++;
          } catch (error) {
            result.errors++;
          }
        }
      } catch (error) {
        this.logger.warn('Worlds table not found or error importing');
      }

      // Import avatars
      this.logger.info('Importing avatars...');
      try {
        const avatars = db.prepare('SELECT * FROM avatars').all() as any[];
        for (const avatar of avatars) {
          try {
            await this.storage.insert('avatars', {
              id: avatar.id,
              name: avatar.name,
              description: avatar.description,
              author_id: avatar.authorId || avatar.author_id,
              author_name: avatar.authorName || avatar.author_name,
              image_url: avatar.imageUrl || avatar.image_url,
              thumbnail_url: avatar.thumbnailImageUrl || avatar.thumbnail_url,
              release_status: avatar.releaseStatus || avatar.release_status,
              tags: JSON.stringify(avatar.tags ? JSON.parse(avatar.tags) : []),
            });
            result.details.avatars++;
            result.imported++;
          } catch (error) {
            result.errors++;
          }
        }
      } catch (error) {
        this.logger.warn('Avatars table not found or error importing');
      }

      this.logger.info('VRCX import completed', result);
    } catch (error) {
      this.logger.error('Import failed:', error);
      throw error;
    }

    return result;
  }
}
