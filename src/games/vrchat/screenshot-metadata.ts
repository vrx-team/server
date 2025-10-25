import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import fs from 'fs/promises';
import path from 'path';

export interface ScreenshotMetadata {
  id?: number;
  filePath: string;
  worldId?: string;
  worldName?: string;
  authorId?: string;
  authorName?: string;
  players?: string[]; // User IDs in screenshot
  timestamp: Date;
  width?: number;
  height?: number;
  fileSize?: number;
}

/**
 * VRChat Screenshot Metadata Manager
 * Manages screenshot metadata and embedding
 * Based on VRCX ScreenshotMetadata
 */
export class VRChatScreenshotManager {
  private logger = Logger.getInstance();

  constructor(private storage: StorageManager) {}

  /**
   * Add screenshot metadata
   */
  public async addScreenshot(metadata: ScreenshotMetadata): Promise<number> {
    this.logger.info(`Adding screenshot metadata: ${metadata.filePath}`);

    const id = await this.storage.insert('screenshot_metadata', {
      file_path: metadata.filePath,
      world_id: metadata.worldId || '',
      world_name: metadata.worldName || '',
      author_id: metadata.authorId || '',
      author_name: metadata.authorName || '',
      players: JSON.stringify(metadata.players || []),
      timestamp: metadata.timestamp.toISOString(),
      width: metadata.width || 0,
      height: metadata.height || 0,
      file_size: metadata.fileSize || 0,
    });

    return id as number;
  }

  /**
   * Get screenshot metadata by path
   */
  public async getScreenshot(filePath: string): Promise<ScreenshotMetadata | null> {
    const result = await this.storage.getOne('screenshot_metadata', { file_path: filePath });

    if (!result) return null;

    const row = result as any;

    return {
      id: row.id,
      filePath: row.file_path,
      worldId: row.world_id,
      worldName: row.world_name,
      authorId: row.author_id,
      authorName: row.author_name,
      players: row.players ? JSON.parse(row.players) : [],
      timestamp: new Date(row.timestamp),
      width: row.width,
      height: row.height,
      fileSize: row.file_size,
    };
  }

  /**
   * Get all screenshots
   */
  public async getAllScreenshots(limit = 100): Promise<ScreenshotMetadata[]> {
    const results = await this.storage.get('screenshot_metadata', {});

    return (results as any[])
      .map((row) => ({
        id: row.id,
        filePath: row.file_path,
        worldId: row.world_id,
        worldName: row.world_name,
        authorId: row.author_id,
        authorName: row.author_name,
        players: row.players ? JSON.parse(row.players) : [],
        timestamp: new Date(row.timestamp),
        width: row.width,
        height: row.height,
        fileSize: row.file_size,
      }))
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get screenshots by world
   */
  public async getScreenshotsByWorld(worldId: string): Promise<ScreenshotMetadata[]> {
    const results = await this.storage.get('screenshot_metadata', { world_id: worldId });

    return (results as any[]).map((row) => ({
      id: row.id,
      filePath: row.file_path,
      worldId: row.world_id,
      worldName: row.world_name,
      authorId: row.author_id,
      authorName: row.author_name,
      players: row.players ? JSON.parse(row.players) : [],
      timestamp: new Date(row.timestamp),
      width: row.width,
      height: row.height,
      fileSize: row.file_size,
    }));
  }

  /**
   * Delete screenshot metadata
   */
  public async deleteScreenshot(id: number): Promise<void> {
    await this.storage.delete('screenshot_metadata', { id });
  }

  /**
   * Check if file exists
   */
  public async checkFileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }
}
