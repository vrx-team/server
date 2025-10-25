import express, { Express } from 'express';
import { createServer, Server as HTTPServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { Logger } from './core/logger.js';
import { StorageManager } from './storage/storage-manager.js';
import { PluginManager } from './plugins/plugin-manager.js';
import { GameManager } from './games/game-manager.js';
import { OSCManager } from './osc/osc-manager.js';
import { IPCManager } from './ipc/ipc-manager.js';
import { I18nManager } from './core/i18n.js';
import { apiRouter } from './api/index.js';
import { setupWebSocket } from './websocket/index.js';

export class Server {
  private app: Express;
  private httpServer: HTTPServer;
  private io: SocketIOServer;
  private logger = Logger.getInstance();
  private storageManager: StorageManager;
  private pluginManager: PluginManager;
  private gameManager: GameManager;
  private oscManager: OSCManager;
  private ipcManager: IPCManager;
  private i18n: I18nManager;

  constructor() {
    this.app = express();
    this.httpServer = createServer(this.app);
    this.io = new SocketIOServer(this.httpServer, {
      cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST'],
      },
    });

    this.storageManager = new StorageManager();
    this.pluginManager = new PluginManager();
    this.gameManager = new GameManager(this.storageManager);
    this.oscManager = new OSCManager();
    this.ipcManager = new IPCManager();
    this.i18n = new I18nManager();
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet());
    this.app.use(cors());
    this.app.use(compression());

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Logging middleware
    this.app.use((req, res, next) => {
      this.logger.debug(`${req.method} ${req.path}`);
      next();
    });
  }

  private setupRoutes(): void {
    // Attach storage manager to request context
    this.app.use((req, res, next) => {
      (req as any).storage = this.storageManager;
      next();
    });

    this.app.use('/api', apiRouter);

    // Health check
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'ok',
        version: process.env.npm_package_version || '0.1.0',
        uptime: process.uptime(),
      });
    });

    // 404 handler
    this.app.use((req, res) => {
      res.status(404).json({ error: 'Not found' });
    });

    // Error handler
    this.app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      this.logger.error('Express error:', err);
      res.status(500).json({ error: 'Internal server error' });
    });
  }

  public async start(): Promise<void> {
    try {
      // Initialize i18n
      await this.i18n.init();
      this.logger.info('I18n initialized');

      // Initialize storage
      await this.storageManager.init();
      this.logger.info('Storage initialized');

      // Setup Express
      this.setupMiddleware();
      this.setupRoutes();

      // Setup WebSocket
      setupWebSocket(this.io, {
        storageManager: this.storageManager,
        pluginManager: this.pluginManager,
        gameManager: this.gameManager,
        oscManager: this.oscManager,
      });

      // Initialize game managers
      await this.gameManager.init();
      this.logger.info('Game managers initialized');

      // Initialize OSC if enabled
      if (process.env.OSC_ENABLED === 'true') {
        await this.oscManager.init();
        this.logger.info('OSC manager initialized');
      }

      // Initialize IPC if enabled
      if (process.env.IPC_ENABLED === 'true') {
        await this.ipcManager.init();
        this.logger.info('IPC manager initialized');
      }

      // Initialize plugins
      await this.pluginManager.init(this.storageManager);
      this.logger.info('Plugin manager initialized');

      // Start HTTP server
      const port = parseInt(process.env.PORT || '3000', 10);
      const host = process.env.HOST || '0.0.0.0';

      await new Promise<void>((resolve) => {
        this.httpServer.listen(port, host, () => {
          this.logger.info(`Server listening on http://${host}:${port}`);
          resolve();
        });
      });
    } catch (error) {
      this.logger.error('Failed to start server:', error);
      throw error;
    }
  }

  public async stop(): Promise<void> {
    this.logger.info('Stopping server...');

    await this.pluginManager.shutdown();
    await this.ipcManager.shutdown();
    await this.oscManager.shutdown();
    await this.gameManager.shutdown();
    await this.storageManager.close();

    await new Promise<void>((resolve) => {
      this.httpServer.close(() => resolve());
    });

    this.logger.info('Server stopped');
  }
}
