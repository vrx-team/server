import { EventEmitter } from 'events';
import { exec } from 'child_process';
import { promisify } from 'util';
import { Logger } from '../../core/logger.js';
import os from 'os';

const execAsync = promisify(exec);

export interface ProcessStatus {
  isRunning: boolean;
  pid?: number;
  startTime?: Date;
}

/**
 * VRChat Process Monitor
 * Detects when VRChat is running and tracks process lifecycle
 */
export class VRChatProcessMonitor extends EventEmitter {
  private logger = Logger.getInstance();
  private checkInterval: NodeJS.Timeout | null = null;
  private lastStatus: ProcessStatus = { isRunning: false };
  private processName: string;

  constructor() {
    super();
    this.processName = this.getProcessName();
  }

  private getProcessName(): string {
    const platform = os.platform();
    if (platform === 'win32') {
      return 'VRChat.exe';
    } else if (platform === 'darwin') {
      return 'VRChat';
    } else {
      // Linux
      return 'VRChat.exe'; // Through Wine/Proton
    }
  }

  public async start(intervalMs = 5000): Promise<void> {
    this.logger.info('Starting VRChat process monitor...');

    // Initial check
    await this.checkProcess();

    // Set up periodic checking
    this.checkInterval = setInterval(async () => {
      await this.checkProcess();
    }, intervalMs);

    this.logger.info(`VRChat process monitor started (checking every ${intervalMs}ms)`);
  }

  public stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      this.logger.info('VRChat process monitor stopped');
    }
  }

  private async checkProcess(): Promise<void> {
    try {
      const status = await this.getProcessStatus();

      // Detect state changes
      if (status.isRunning !== this.lastStatus.isRunning) {
        if (status.isRunning) {
          this.logger.info(`VRChat started (PID: ${status.pid})`);
          this.emit('game-started', status);
        } else {
          this.logger.info('VRChat stopped');
          this.emit('game-stopped', this.lastStatus);
        }
      }

      this.lastStatus = status;
      this.emit('status', status);
    } catch (error) {
      this.logger.error(`Error checking VRChat process: ${(error as Error).message}`);
    }
  }

  private async getProcessStatus(): Promise<ProcessStatus> {
    const platform = os.platform();

    try {
      if (platform === 'win32') {
        return await this.getProcessStatusWindows();
      } else if (platform === 'darwin') {
        return await this.getProcessStatusMac();
      } else {
        return await this.getProcessStatusLinux();
      }
    } catch (error) {
      return { isRunning: false };
    }
  }

  private async getProcessStatusWindows(): Promise<ProcessStatus> {
    try {
      const { stdout } = await execAsync(`tasklist /FI "IMAGENAME eq ${this.processName}" /FO CSV /NH`);

      if (stdout.includes(this.processName)) {
        // Extract PID from CSV output
        const match = stdout.match(/"(\d+)"/);
        const pid = match ? parseInt(match[1], 10) : undefined;

        return {
          isRunning: true,
          pid,
          startTime: new Date(), // Would need WMI to get actual start time
        };
      }

      return { isRunning: false };
    } catch (error) {
      return { isRunning: false };
    }
  }

  private async getProcessStatusMac(): Promise<ProcessStatus> {
    try {
      const { stdout } = await execAsync(`ps aux | grep -i "${this.processName}" | grep -v grep`);

      if (stdout.trim()) {
        const parts = stdout.trim().split(/\s+/);
        const pid = parseInt(parts[1], 10);

        return {
          isRunning: true,
          pid,
        };
      }

      return { isRunning: false };
    } catch (error) {
      return { isRunning: false };
    }
  }

  private async getProcessStatusLinux(): Promise<ProcessStatus> {
    try {
      // Check for VRChat through Wine/Proton
      const { stdout } = await execAsync('pgrep -f VRChat');

      if (stdout.trim()) {
        const pid = parseInt(stdout.trim().split('\n')[0], 10);

        return {
          isRunning: true,
          pid,
        };
      }

      return { isRunning: false };
    } catch (error) {
      return { isRunning: false };
    }
  }

  public async isGameRunning(): Promise<boolean> {
    const status = await this.getProcessStatus();
    return status.isRunning;
  }

  public getLastStatus(): ProcessStatus {
    return { ...this.lastStatus };
  }
}
