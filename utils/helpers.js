import jwt from 'jsonwebtoken';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';
import fs from 'fs';
import { useMongoUploads } from '../config/uploads.js';
import { storeMongoUpload } from './mongoUploads.js';

// Generate JWT token
export const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'chatsphere_jwt_secret_key_123456', {
    expiresIn: process.env.JWT_EXPIRE || '30d',
  });
};

let googlePublicKeys = null;
let googlePublicKeysExpires = 0;

const fetchGooglePublicKeys = async () => {
  const now = Date.now();
  if (googlePublicKeys && now < googlePublicKeysExpires) {
    return googlePublicKeys;
  }
  const res = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  const cacheControl = res.headers.get('cache-control');
  let maxAge = 3600; // default 1 hour
  if (cacheControl) {
    const match = cacheControl.match(/max-age=(\d+)/);
    if (match) {
      maxAge = parseInt(match[1], 10);
    }
  }
  googlePublicKeys = await res.json();
  googlePublicKeysExpires = now + (maxAge * 1000);
  return googlePublicKeys;
};

// Verify Firebase ID Token cryptographically using Google public keys
export const verifyFirebaseToken = async (idToken) => {
  if (!idToken) throw new Error('No token provided');

  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || !decoded.header || !decoded.header.kid) {
    throw new Error('Invalid token format');
  }

  const kid = decoded.header.kid;
  const keys = await fetchGooglePublicKeys();
  const cert = keys[kid];
  if (!cert) {
    throw new Error('Claimed key ID not found in Google certificates');
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || 'chat-website-1a071';

  return new Promise((resolve, reject) => {
    jwt.verify(idToken, cert, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`
    }, (err, payload) => {
      if (err) {
        return reject(new Error('Firebase token verification failed: ' + err.message));
      }
      resolve(payload);
    });
  });
};

// Upload media file helper
export const uploadFile = async (file, folder = 'chatsphere') => {
  if (!file) return null;

  try {
    if (useMongoUploads) {
      const url = await storeMongoUpload(file);
      await fs.promises.unlink(file.path).catch(error => console.error('Error deleting temp file:', error.message));
      return { url, fileName: file.originalname, fileSize: file.size };
    } else if (isCloudinaryConfigured) {
      // Determine resource type based on mime type
      let resourceType = 'auto';
      if (file.mimetype.startsWith('video/')) {
        resourceType = 'video';
      } else if (file.mimetype.startsWith('image/')) {
        resourceType = 'image';
      } else {
        resourceType = 'raw';
      }

      const result = await cloudinary.uploader.upload(file.path, {
        folder: folder,
        resource_type: resourceType,
      });

      // Delete local temporary file
      try {
        fs.unlinkSync(file.path);
      } catch (err) {
        console.error('Error deleting temp file:', err.message);
      }

      return {
        url: result.secure_url,
        fileName: file.originalname,
        fileSize: file.size,
      };
    } else {
      // Return local static path
      const localUrl = `/uploads/${file.filename}`;
      return {
        url: localUrl,
        fileName: file.originalname,
        fileSize: file.size,
      };
    }
  } catch (error) {
    console.error('File Upload Error:', error);
    // Attempt local cleanup on Cloudinary failure
    try {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    } catch (err) {
      console.error('Error in temp file cleanup:', err.message);
    }
    throw new Error('File upload failed: ' + error.message);
  }
};
