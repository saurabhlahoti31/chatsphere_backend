import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { isCloudinaryConfigured } from '../config/cloudinary.js';
import { hasPersistentUploadDirectory, uploadDirectory } from '../config/uploads.js';

// Ensure uploads directory exists
fs.mkdirSync(uploadDirectory, { recursive: true });

// Multer disk storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDirectory);
  },
  filename: (req, file, cb) => {
    // Generate unique name: timestamp + random number + original extension
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  },
});

// File filter (allowing images, video, audio, pdf, docx, zip)
const fileFilter = (req, file, cb) => {
  if (process.env.RENDER === 'true' && !isCloudinaryConfigured && !hasPersistentUploadDirectory) {
    const error = new Error('File sharing is unavailable until persistent storage is configured.');
    error.statusCode = 503;
    return cb(error);
  }

  const allowedExtensions = [
    '.png', '.jpg', '.jpeg', '.gif', '.webp', // Images
    '.mp4', '.mov', '.avi', '.mkv',           // Videos
    '.mp3', '.wav', '.ogg', '.m4a',           // Audio
    '.pdf',                                   // PDFs
    '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', // Documents
    '.zip', '.rar', '.7z'                     // Archives
  ];
  
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${ext} is not supported.`), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB maximum file size
  },
});

export default upload;
