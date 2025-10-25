import { EventEmitter } from 'events';
import { Logger } from '../../core/logger.js';
import { StorageManager } from '../../storage/storage-manager.js';
import { spawn, exec } from 'child_process';
import { promisify } from 'util';
import os from 'os';
import path from 'path';
import fs from 'fs/promises';

const execAsync = promisify(exec);

export interface LaunchApp {
  id: string;
  name: string;
  path: string;
  arguments?: string;
  enabled: boolean;
  launchOnVRStart?: boolean; // Launch when VR mode starts
  launchOnDesktopStart?: boolean; // Launch when desktop mode starts
  killOnExit?: boolean; // Kill when VRChat exits
}

/**
 * VRChat Launch Manager
 * Auto-launches applications when VRChat starts
 * Based on VRCX AutoAppLaunchManager
 */
export class VRChatLaunchManager extends EventEmitter {
  private logger = Logger.getInstance();
  private launchedProcesses = new Map<string, number[]>(); // app id -> pids

  constructor(private storage: StorageManager) {
    super();
  }

  /**
   * Get all launch apps
   */
  public async getLaunchApps(): Promise<LaunchApp[]> {
    const results = await this.storage.get('launch_apps', {});

    return (results as any[]).map((row) => ({
      id: row.id,
      name: row.name,
      path: row.path,
      arguments: row.arguments,
      enabled: row.enabled === 1,
      launchOnVRStart: row.launch_on_vr_start === 1,
      launchOnDesktopStart: row.launch_on_desktop_start === 1,
      killOnExit: row.kill_on_exit === 1,
    }));
  }

  /**
   * Add launch app
   */
  public async addLaunchApp(app: LaunchApp): Promise<string> {
    this.logger.info(`Adding launch app: ${app.name}`);

    await this.storage.insert('launch_apps', {
      id: app.id,
      name: app.name,
      path: app.path,
      arguments: app.arguments || '',
      enabled: app.enabled ? 1 : 0,
      launch_on_vr_start: app.launchOnVRStart ? 1 : 0,
      launch_on_desktop_start: app.launchOnDesktopStart ? 1 : 0,
      kill_on_exit: app.killOnExit ? 1 : 0,
    });

    return app.id;
  }

  /**
   * Update launch app
   */
  public async updateLaunchApp(appId: string, updates: Partial<LaunchApp>): Promise<void> {
    const data: Record<string, unknown> = {};

    if (updates.name !== undefined) data.name = updates.name;
    if (updates.path !== undefined) data.path = updates.path;
    if (updates.arguments !== undefined) data.arguments = updates.arguments;
    if (updates.enabled !== undefined) data.enabled = updates.enabled ? 1 : 0;
    if (updates.launchOnVRStart !== undefined) data.launch_on_vr_start = updates.launchOnVRStart ? 1 : 0;
    if (updates.launchOnDesktopStart !== undefined) data.launch_on_desktop_start = updates.launchOnDesktopStart ? 1 : 0;
    if (updates.killOnExit !== undefined) data.kill_on_exit = updates.killOnExit ? 1 : 0;

    await this.storage.update('launch_apps', { id: appId }, data);
  }

  /**
   * Delete launch app
   */
  public async deleteLaunchApp(appId: string): Promise<void> {
    await this.storage.delete('launch_apps', { id: appId });

    // Kill any running processes
    await this.killAppProcesses(appId);
  }

  /**
   * Launch an app
   */
  public async launchApp(appId: string): Promise<number | null> {
    const app = await this.storage.getOne('launch_apps', { id: appId });
    if (!app) {
      this.logger.error(`Launch app not found: ${appId}`);
      return null;
    }

    const appData = app as any;

    if (!appData.enabled) {
      this.logger.info(`Launch app disabled: ${appData.name}`);
      return null;
    }

    try {
      this.logger.info(`Launching app: ${appData.name} (${appData.path})`);

      const args = appData.arguments ? appData.arguments.split(' ') : [];

      const child = spawn(appData.path, args, {
        detached: true,
        stdio: 'ignore',
      });

      child.unref();

      const pid = child.pid;

      if (pid) {
        // Track launched process
        if (!this.launchedProcesses.has(appId)) {
          this.launchedProcesses.set(appId, []);
        }
        this.launchedProcesses.get(appId)!.push(pid);

        this.logger.info(`Launched ${appData.name} (PID: ${pid})`);
        this.emit('app-launched', { appId, appName: appData.name, pid });

        return pid;
      }

      return null;
    } catch (error) {
      this.logger.error(`Failed to launch app ${appData.name}: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Kill all processes for an app
   */
  public async killAppProcesses(appId: string): Promise<void> {
    const pids = this.launchedProcesses.get(appId);
    if (!pids || pids.length === 0) return;

    this.logger.info(`Killing ${pids.length} process(es) for app ${appId}`);

    for (const pid of pids) {
      try {
        if (os.platform() === 'win32') {
          await execAsync(`taskkill /PID ${pid} /F /T`);
        } else {
          process.kill(pid, 'SIGTERM');
        }
      } catch (error) {
        // Process might already be dead
        this.logger.debug(`Could not kill PID ${pid}: ${(error as Error).message}`);
      }
    }

    this.launchedProcesses.delete(appId);
  }

  /**
   * Kill all launched apps
   */
  public async killAllApps(): Promise<void> {
    const appIds = Array.from(this.launchedProcesses.keys());

    for (const appId of appIds) {
      await this.killAppProcesses(appId);
    }
  }

  /**
   * On VRChat started - launch apps
   */
  public async onGameStarted(isVR: boolean): Promise<void> {
    this.logger.info(`VRChat started (${isVR ? 'VR' : 'Desktop'} mode)`);

    const apps = await this.getLaunchApps();

    for (const app of apps) {
      if (!app.enabled) continue;

      const shouldLaunch =
        (isVR && app.launchOnVRStart) || (!isVR && app.launchOnDesktopStart);

      if (shouldLaunch) {
        await this.launchApp(app.id);
      }
    }
  }

  /**
   * On VRChat stopped - kill apps
   */
  public async onGameStopped(): Promise<void> {
    this.logger.info('VRChat stopped');

    const apps = await this.getLaunchApps();

    for (const app of apps) {
      if (app.killOnExit) {
        await this.killAppProcesses(app.id);
      }
    }
  }
}
