import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'node:os';
import { uploadDirectory, useMongoUploads } from '../config/uploads.js';

// Ensure uploads directory exists
const stagingDirectory = useMongoUploads ? path.join(os.tmpdir(), 'chatsphere-uploads') : uploadDirectory;
fs.mkdirSync(stagingDirectory, { recursive: true });

// Multer disk storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, stagingDirectory);
  },
  filename: (req, file, cb) => {
    // Generate unique name: timestamp + random number + original extension
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  },
});

// File filter (allowing images, video, audio, pdf, docx, zip)
const fileFilter = (req, file, cb) => {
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
