import { Router } from 'express';
import { VRCXImporter } from '../importers/vrcx.js';
import { Logger } from '../core/logger.js';

export const importRouter = Router();
const logger = Logger.getInstance();

importRouter.post('/vrcx', async (req, res) => {
  try {
    const { database } = req.body;

    if (!database) {
      return res.status(400).json({ success: false, error: 'Database file data required' });
    }

    logger.info('Starting VRCX database import...');

    const importer = new VRCXImporter();
    const result = await importer.importFromBase64(database);

    logger.info(`VRCX import completed: ${result.imported} records imported`);

    res.json({
      success: true,
      message: 'VRCX database imported successfully',
      result,
    });
  } catch (error) {
    logger.error('VRCX import failed:', error);
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

importRouter.post('/vrcx/file', async (req, res) => {
  try {
    const { filePath } = req.body;

    if (!filePath) {
      return res.status(400).json({ success: false, error: 'File path required' });
    }

    logger.info(`Starting VRCX database import from file: ${filePath}`);

    const importer = new VRCXImporter();
    const result = await importer.importFromFile(filePath);

    logger.info(`VRCX import completed: ${result.imported} records imported`);

    res.json({
      success: true,
      message: 'VRCX database imported successfully',
      result,
    });
  } catch (error) {
    logger.error('VRCX import failed:', error);
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
