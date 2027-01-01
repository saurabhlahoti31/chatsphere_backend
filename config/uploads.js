import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './cloudinary.js';

const configuredDirectory = process.env.UPLOADS_DIR?.trim();

export const hasPersistentUploadDirectory = Boolean(configuredDirectory && path.isAbsolute(configuredDirectory));
export const uploadDirectory = hasPersistentUploadDirectory
  ? configuredDirectory
  : fileURLToPath(new URL('../uploads/', import.meta.url));
