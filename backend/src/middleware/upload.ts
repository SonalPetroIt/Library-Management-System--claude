import multer from 'multer';
import { env } from '../config/env';
import { BadRequestError } from '../lib/errors';

// CSV bulk upload — kept in memory (A25).
export const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) cb(null, true);
    else cb(new BadRequestError('Only CSV files are accepted'));
  },
});

// Cover image upload (E3 §7.7 size limit, A31). JPG/PNG only.
export const imageUpload = multer({
  storage: multer.diskStorage({
    destination: env.uploadDir,
    filename: (_req, file, cb) => {
      const ext = file.originalname.split('.').pop();
      cb(null, `cover-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`);
    },
  }),
  limits: { fileSize: env.maxCoverImageBytes },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png'].includes(file.mimetype)) cb(null, true);
    else cb(new BadRequestError('Only JPG and PNG images are accepted'));
  },
});
