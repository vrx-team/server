import { Server as SocketIOServer, Socket } from 'socket.io';
import { Logger } from '../core/logger.js';
import { StorageManager } from '../storage/storage-manager.js';
import { PluginManager } from '../plugins/plugin-manager.js';
import { GameManager } from '../games/game-manager.js';
import { OSCManager } from '../osc/osc-manager.js';

interface ServerContext {
  storageManager: StorageManager;
  pluginManager: PluginManager;
  gameManager: GameManager;
  oscManager: OSCManager;
}

const logger = Logger.getInstance();

export function setupWebSocket(io: SocketIOServer, context: ServerContext): void {
  io.on('connection', (socket: Socket) => {
    logger.info(`WebSocket client connected: ${socket.id}`);

    // Subscribe to game events
    socket.on('subscribe:game-events', (game: string) => {
      socket.join(`game:${game}`);
      logger.debug(`Client ${socket.id} subscribed to ${game} events`);
    });

    // Subscribe to OSC events
    socket.on('subscribe:osc', () => {
      socket.join('osc');
      logger.debug(`Client ${socket.id} subscribed to OSC events`);
    });

    // Subscribe to plugin events
    socket.on('subscribe:plugins', () => {
      socket.join('plugins');
      logger.debug(`Client ${socket.id} subscribed to plugin events`);
    });

    // Send OSC message
    socket.on('osc:send', async (data: { address: string; args: any[] }) => {
      try {
        await context.oscManager.send(data.address, ...data.args);
        socket.emit('osc:sent', { success: true });
      } catch (error) {
        socket.emit('osc:error', { error: (error as Error).message });
      }
    });

    // Plugin management
    socket.on('plugin:enable', async (pluginId: string) => {
      try {
        await context.pluginManager.enablePlugin(pluginId);
        io.to('plugins').emit('plugin:enabled', { pluginId });
      } catch (error) {
        socket.emit('plugin:error', { error: (error as Error).message });
      }
    });

    socket.on('plugin:disable', async (pluginId: string) => {
      try {
        await context.pluginManager.disablePlugin(pluginId);
        io.to('plugins').emit('plugin:disabled', { pluginId });
      } catch (error) {
        socket.emit('plugin:error', { error: (error as Error).message });
      }
    });

    socket.on('disconnect', () => {
      logger.info(`WebSocket client disconnected: ${socket.id}`);
    });
  });

  // Set up event forwarders from game managers
  context.gameManager.on('event', (event) => {
    io.to(`game:${event.game}`).emit('game-event', event);
  });

  // Set up event forwarders from OSC manager
  context.oscManager.on('message', (message) => {
    io.to('osc').emit('osc-message', message);
  });
}
