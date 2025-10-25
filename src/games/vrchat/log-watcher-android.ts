import { EventEmitter } from 'events';
import { watch, FSWatcher } from 'chokidar';
import fs from 'fs/promises';
import path from 'path';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { GameEvent } from '../game-manager.js';

/**
 * VRChat log watcher for Android/Quest platforms
 * Monitors logs from VRChat mobile app
 */
export class VRChatAndroidLogWatcher extends EventEmitter {
  private logger = Logger.getInstance();
  private watcher: FSWatcher | null = null;
  private logPath: string;
  private currentFile: string | null = null;
  private filePosition = 0;

  constructor(private storage: StorageManager) {
    super();
    this.logPath = this.getLogPath();
  }

  private getLogPath(): string {
    // Android/Quest path
    const basePath = process.env.VRCHAT_ANDROID_LOG_PATH || '/sdcard/Android/data/com.vrchat.mobile/files';
    return basePath;
  }

  public async start(): Promise<void> {
    this.logger.info(`Starting VRChat Android log watcher at: ${this.logPath}`);

    try {
      await fs.access(this.logPath);
    } catch (error) {
      this.logger.warn(`VRChat Android log directory not found: ${this.logPath}`);
      return;
    }

    // Find the latest log file
    const files = await fs.readdir(this.logPath);
    const logFiles = files
      .filter((f) => f.includes('output_log') || f.includes('vrchat'))
      .sort()
      .reverse();

    if (logFiles.length > 0) {
      this.currentFile = path.join(this.logPath, logFiles[0]);
      this.logger.info(`Reading existing VRChat Android log file: ${this.currentFile}`);
      await this.readLogFile(this.currentFile);
    }

    // Watch for new/changed log files
    this.watcher = watch(this.logPath, {
      persistent: true,
      ignoreInitial: true,
    });

    this.watcher.on('add', async (filePath) => {
      if (filePath.includes('output_log') || filePath.includes('vrchat')) {
        this.logger.info(`New VRChat Android log file detected: ${filePath}`);
        this.currentFile = filePath;
        this.filePosition = 0;
        await this.readLogFile(filePath);
      }
    });

    this.watcher.on('change', async (filePath) => {
      if (filePath === this.currentFile) {
        await this.readLogFile(filePath);
      }
    });

    this.logger.info('VRChat Android log watcher started');
  }

  public async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
      this.logger.info('VRChat Android log watcher stopped');
    }
  }

  private async readLogFile(filePath: string): Promise<void> {
    try {
      const stat = await fs.stat(filePath);
      if (stat.size < this.filePosition) {
        this.filePosition = 0;
      }

      const buffer = Buffer.alloc(stat.size - this.filePosition);
      const file = await fs.open(filePath, 'r');
      await file.read(buffer, 0, buffer.length, this.filePosition);
      await file.close();

      this.filePosition = stat.size;

      const content = buffer.toString('utf-8');
      const lines = content.split('\n');

      for (const line of lines) {
        if (line.trim()) {
          this.parseLine(line);
        }
      }
    } catch (error) {
      this.logger.error(`Error reading VRChat Android log file: ${(error as Error).message}`);
    }
  }

  private parseLine(line: string): void {
    const timestamp = new Date();

    // Quest/Android logs have similar patterns to PC but may have different formatting
    // Parse player events
    if (line.includes('OnPlayerJoined')) {
      const match = line.match(/OnPlayerJoined[:\s]+(.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'android',
          type: 'player_joined',
          data: { username },
          timestamp,
        });
      }
    }

    if (line.includes('OnPlayerLeft')) {
      const match = line.match(/OnPlayerLeft[:\s]+(.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'android',
          type: 'player_left',
          data: { username },
          timestamp,
        });
      }
    }

    // Location changes
    if (line.includes('Entering Room') || line.includes('Joining world')) {
      const match = line.match(/(?:Entering Room|Joining world)[:\s]+(.+)/);
      if (match) {
        const location = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'android',
          type: 'location_change',
          data: { location },
          timestamp,
        });
      }
    }

    // Avatar changes
    if (line.includes('Switching to avatar')) {
      const match = line.match(/avtr_[a-f0-9-]+/);
      if (match) {
        const avatarId = match[0];
        this.emitEvent({
          game: 'vrchat',
          platform: 'android',
          type: 'avatar_change',
          data: { avatarId },
          timestamp,
        });
      }
    }
  }

  private emitEvent(event: GameEvent): void {
    this.logger.debug(`VRChat Android event: ${event.type}`, event.data);

    // Store in database
    this.storage
      .insert('game_logs', {
        game: event.game,
        platform: event.platform,
        log_type: event.type,
        data: JSON.stringify(event.data),
        timestamp: event.timestamp.toISOString(),
      })
      .catch((error) => {
        this.logger.error(`Failed to store game log: ${error.message}`);
      });

    // Emit event
    this.emit('event', event);
  }
}
