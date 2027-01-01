import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCloudinaryConfigured } from './cloudinary.js';

const configuredDirectory = process.env.UPLOADS_DIR?.trim();

const hasPersistentUploadDirectory = Boolean(configuredDirectory && path.isAbsolute(configuredDirectory));
export const useMongoUploads = process.env.RENDER === 'true' && !isCloudinaryConfigured && !hasPersistentUploadDirectory;
export const uploadDirectory = hasPersistentUploadDirectory
  ? configuredDirectory
  : fileURLToPath(new URL('../uploads/', import.meta.url));
