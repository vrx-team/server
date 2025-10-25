#!/usr/bin/env node
import { config } from 'dotenv';
import { Server } from './server.js';
import { Logger } from './core/logger.js';

// Load environment variables
config();

const logger = Logger.getInstance();

async function main() {
  logger.info('Starting VRX Server...');

  const server = new Server();

  await server.start();

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    await server.stop();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  logger.info('VRX Server started successfully');
}

main().catch((error) => {
  logger.error('Failed to start VRX Server:', error);
  process.exit(1);
});
