import { EventEmitter } from 'events';
import { watch, FSWatcher } from 'chokidar';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { GameEvent } from '../game-manager.js';

export class ChilloutVRLogWatcher extends EventEmitter {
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
    const platform = os.platform();
    let basePath = process.env.CHILLOUT_LOG_PATH;

    if (!basePath) {
      if (platform === 'win32') {
        basePath = path.join(
          os.homedir(),
          'AppData',
          'LocalLow',
          'Alpha Blend Interactive',
          'ChilloutVR'
        );
      } else {
        // Linux/Wine
        basePath = path.join(
          os.homedir(),
          '.steam',
          'steam',
          'steamapps',
          'compatdata',
          '661130',
          'pfx',
          'drive_c',
          'users',
          'steamuser',
          'AppData',
          'LocalLow',
          'Alpha Blend Interactive',
          'ChilloutVR'
        );
      }
    }

    return basePath;
  }

  public async start(): Promise<void> {
    this.logger.info(`Starting ChilloutVR log watcher at: ${this.logPath}`);

    try {
      await fs.access(this.logPath);
    } catch (error) {
      this.logger.warn(`ChilloutVR log directory not found: ${this.logPath}`);
      return;
    }

    // Find the latest log file
    const files = await fs.readdir(this.logPath);
    const logFiles = files
      .filter((f) => f.startsWith('output_log') && f.endsWith('.txt'))
      .sort()
      .reverse();

    if (logFiles.length > 0) {
      this.currentFile = path.join(this.logPath, logFiles[0]);
      this.logger.info(`Reading existing ChilloutVR log file: ${this.currentFile}`);
      await this.readLogFile(this.currentFile);
    }

    // Watch for new log files
    this.watcher = watch(this.logPath, {
      persistent: true,
      ignoreInitial: true,
    });

    this.watcher.on('add', async (filePath) => {
      if (filePath.includes('output_log') && filePath.endsWith('.txt')) {
        this.logger.info(`New ChilloutVR log file detected: ${filePath}`);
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

    this.logger.info('ChilloutVR log watcher started');
  }

  public async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
      this.logger.info('ChilloutVR log watcher stopped');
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
      this.logger.error(`Error reading ChilloutVR log file: ${(error as Error).message}`);
    }
  }

  private parseLine(line: string): void {
    const timestamp = new Date();

    // ChilloutVR log patterns (similar to VRChat but with CVR-specific markers)
    
    // Player joined
    if (line.includes('Player joined:') || line.includes('OnPlayerJoined')) {
      const match = line.match(/(?:Player joined:|OnPlayerJoined)\s*(.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'chillout',
          platform: 'pc',
          type: 'player_joined',
          data: { username },
          timestamp,
        });
      }
    }

    // Player left
    if (line.includes('Player left:') || line.includes('OnPlayerLeft')) {
      const match = line.match(/(?:Player left:|OnPlayerLeft)\s*(.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'chillout',
          platform: 'pc',
          type: 'player_left',
          data: { username },
          timestamp,
        });
      }
    }

    // Entering world
    if (line.includes('Entering world:') || line.includes('Loading world')) {
      const match = line.match(/(?:Entering world:|Loading world)\s*(.+)/);
      if (match) {
        const location = match[1].trim();
        this.emitEvent({
          game: 'chillout',
          platform: 'pc',
          type: 'location_change',
          data: { location },
          timestamp,
        });
      }
    }

    // Avatar change
    if (line.includes('Avatar changed:') || line.includes('Switching avatar')) {
      const match = line.match(/(?:Avatar changed:|Switching avatar)\s*(.+)/);
      if (match) {
        const avatarInfo = match[1].trim();
        this.emitEvent({
          game: 'chillout',
          platform: 'pc',
          type: 'avatar_change',
          data: { avatar: avatarInfo },
          timestamp,
        });
      }
    }
  }

  private emitEvent(event: GameEvent): void {
    this.logger.debug(`ChilloutVR event: ${event.type}`, event.data);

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
