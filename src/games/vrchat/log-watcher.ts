import { EventEmitter } from 'events';
import { watch, FSWatcher } from 'chokidar';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { GameEvent } from '../game-manager.js';

export class VRChatLogWatcher extends EventEmitter {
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
    let basePath = process.env.VRCHAT_LOG_PATH;

    if (!basePath) {
      if (platform === 'win32') {
        basePath = path.join(
          os.homedir(),
          'AppData',
          'LocalLow',
          'VRChat',
          'VRChat'
        );
      } else if (platform === 'android') {
        basePath = '/sdcard/Android/data/com.vrchat.mobile/files';
      } else {
        // Linux/Wine
        basePath = path.join(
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

    return basePath;
  }

  public async start(): Promise<void> {
    this.logger.info(`Starting VRChat log watcher at: ${this.logPath}`);

    try {
      // Check if log directory exists
      await fs.access(this.logPath);
    } catch (error) {
      this.logger.warn(`VRChat log directory not found: ${this.logPath}`);
      return;
    }

    // Find the latest log file
    const files = await fs.readdir(this.logPath);
    const logFiles = files
      .filter((f) => f.startsWith('output_log_') && f.endsWith('.txt'))
      .sort()
      .reverse();

    if (logFiles.length > 0) {
      this.currentFile = path.join(this.logPath, logFiles[0]);
      this.logger.info(`Reading existing log file: ${this.currentFile}`);
      await this.readLogFile(this.currentFile);
    }

    // Watch for new log files
    this.watcher = watch(this.logPath, {
      persistent: true,
      ignoreInitial: true,
    });

    this.watcher.on('add', async (filePath) => {
      if (filePath.includes('output_log_') && filePath.endsWith('.txt')) {
        this.logger.info(`New log file detected: ${filePath}`);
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

    this.logger.info('VRChat log watcher started');
  }

  public async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
      this.logger.info('VRChat log watcher stopped');
    }
  }

  private async readLogFile(filePath: string): Promise<void> {
    try {
      const stat = await fs.stat(filePath);
      if (stat.size < this.filePosition) {
        // File was truncated, start from beginning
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
      this.logger.error(`Error reading log file: ${(error as Error).message}`);
    }
  }

  private parseLine(line: string): void {
    // Extract timestamp from log line format: "2020.10.31 23:36:28 Log - ..."
    let timestamp = new Date();
    const timeMatch = line.match(/^(\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2})/);
    if (timeMatch) {
      const [year, month, day, hour, minute, second] = timeMatch[1].split(/[.\s:]/);
      timestamp = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second));
    }

    // Parse different log types
    // OnPlayerJoined
    if (line.includes('[NetworkManager] OnPlayerJoined') || line.includes('[Behaviour] OnPlayerJoined')) {
      const match = line.match(/OnPlayerJoined (.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'player_joined',
          data: { username },
          timestamp,
        });
      }
    }

    // OnPlayerLeft
    if (line.includes('[NetworkManager] OnPlayerLeft') || line.includes('[Behaviour] OnPlayerLeft')) {
      const match = line.match(/OnPlayerLeft (.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'player_left',
          data: { username },
          timestamp,
        });
      }
    }

    // Entering Room
    if (line.includes('[Behaviour] Entering Room:') || line.includes('[RoomManager] Entering Room:')) {
      const match = line.match(/Entering Room:\s*(.+)/);
      if (match) {
        const location = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'location_change',
          data: { location },
          timestamp,
        });
      }
    }

    // Destination fetching (world loading)
    if (line.includes('[VRCFlowManagerVRC] Destination fetching:')) {
      const match = line.match(/Destination fetching:\s*(wrld_[a-f0-9-]+)/);
      if (match) {
        const worldId = match[1];
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'world_loading',
          data: { worldId },
          timestamp,
        });
      }
    }

    // Destination set (instance info)
    if (line.includes('[Behaviour] Destination set:')) {
      const match = line.match(/Destination set:\s*(.+)/);
      if (match) {
        const location = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'destination_set',
          data: { location },
          timestamp,
        });
      }
    }

    // Joining or Creating Room
    if (line.includes('[RoomManager] Joining')) {
      const match = line.match(/Joining\s+(.+)/);
      if (match) {
        const location = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'joining_room',
          data: { location },
          timestamp,
        });
      }
    }

    // Successfully joined room
    if (line.includes('[RoomManager] Successfully joined room')) {
      this.emitEvent({
        game: 'vrchat',
        platform: 'pc',
        type: 'joined_room',
        data: {},
        timestamp,
      });
    }

    // Portal spawn
    if (line.includes('[Network Processing] RPC invoked ConfigurePortal')) {
      const match = line.match(/ConfigurePortal.*for (.+)/);
      if (match) {
        const username = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'portal_spawn',
          data: { username },
          timestamp,
        });
      }
    }

    // Screenshot taken
    if (line.includes('[VRCFlowManagerVRC] Took screenshot')) {
      const match = line.match(/Took screenshot to:\s*(.+)/);
      if (match) {
        const path = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'screenshot',
          data: { path },
          timestamp,
        });
      }
    }

    // Avatar change
    if (line.includes('Switching to avatar') || line.includes('SwitchAvatar')) {
      const match = line.match(/(?:Switching to avatar|SwitchAvatar).*?(avtr_[a-f0-9-]+)/);
      if (match) {
        const avatarId = match[1];
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'avatar_change',
          data: { avatarId },
          timestamp,
        });
      }
    }

    // Notification received
    if (line.includes('[API] Received Notification:')) {
      const match = line.match(/Received Notification:\s*<(.+?)>/);
      if (match) {
        const notificationType = match[1];
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'notification',
          data: { notificationType },
          timestamp,
        });
      }
    }

    // Video play
    if (line.includes('Started video load for URL:') || line.includes('Video player playing')) {
      const match = line.match(/(?:Started video load for URL:|Video player playing)\s*(.+)/);
      if (match) {
        const url = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'video_play',
          data: { url },
          timestamp,
        });
      }
    }

    // Master is not sending events (join blocked)
    if (line.includes('[Behaviour] Master is not sending any events!')) {
      this.emitEvent({
        game: 'vrchat',
        platform: 'pc',
        type: 'join_blocked',
        data: { reason: 'Master not sending events' },
        timestamp,
      });
    }

    // Application quit
    if (line.includes('OnApplicationQuit')) {
      this.emitEvent({
        game: 'vrchat',
        platform: 'pc',
        type: 'application_quit',
        data: {},
        timestamp,
      });
    }

    // Desktop/VR mode
    if (line.includes('Desktop mode')) {
      this.emitEvent({
        game: 'vrchat',
        platform: 'pc',
        type: 'desktop_mode',
        data: {},
        timestamp,
      });
    }

    if (line.includes('OpenVR initialized successfully')) {
      this.emitEvent({
        game: 'vrchat',
        platform: 'pc',
        type: 'vr_mode',
        data: {},
        timestamp,
      });
    }

    // OSC errors
    if (line.includes('OSC failed to start')) {
      this.emitEvent({
        game: 'vrchat',
        platform: 'pc',
        type: 'osc_error',
        data: { error: 'OSC failed to start' },
        timestamp,
      });
    }

    // Untrusted URL blocked
    if (line.includes('Untrusted URL blocked:')) {
      const match = line.match(/Untrusted URL blocked:\s*(.+)/);
      if (match) {
        const url = match[1].trim();
        this.emitEvent({
          game: 'vrchat',
          platform: 'pc',
          type: 'untrusted_url_blocked',
          data: { url },
          timestamp,
        });
      }
    }
  }

  private emitEvent(event: GameEvent): void {
    this.logger.debug(`VRChat event: ${event.type}`, event.data);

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
