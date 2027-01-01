import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';

const getBucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });

export async function storeMongoUpload(file) {
  const name = `${randomUUID()}${path.extname(file.filename).toLowerCase()}`;
  const bucket = getBucket();
  const upload = bucket.openUploadStream(name);
  try {
    await pipeline(createReadStream(file.path), upload);
  } catch (error) {
    await bucket.delete(upload.id).catch(() => {});
    throw error;
  }
  return `/uploads/stored/${name}`;
}

export async function serveMongoUpload(req, res, next) {
  const { name } = req.params;
  if (!/^[a-f0-9-]{36}\.[a-z0-9]+$/.test(name)) return next();

  try {
    const bucket = getBucket();
    const file = await bucket.find({ filename: name }).next();
    if (!file) return next();

    const ranges = req.range(file.length);
    res.set('Accept-Ranges', 'bytes');
    if (ranges === -1) {
      return res.set('Content-Range', `bytes */${file.length}`).status(416).end();
    }

    let options;
    let length = file.length;
    if (ranges?.type === 'bytes' && ranges.length === 1) {
      const { start, end } = ranges[0];
      options = { start, end: end + 1 };
      length = end - start + 1;
      res.status(206).set('Content-Range', `bytes ${start}-${end}/${file.length}`);
    }

    res.type(path.extname(name)).set('Content-Length', String(length));
    if (req.method === 'HEAD' || length === 0) return res.end();
    await pipeline(bucket.openDownloadStream(file._id, options), res);
  } catch (error) {
    if (!res.destroyed) next(error);
  }
}
