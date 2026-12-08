import multer from 'multer';
import { AppError } from '../utils/helpers';

const storage = multer.memoryStorage();

const fileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
    'video/mp4',
    'video/webm',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError('Invalid file type', 400));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 },
});

const sheetFileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimes = [
    'text/csv',
    'application/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',
  ];
  const ext = file.originalname.toLowerCase().split('.').pop();
  if (allowedMimes.includes(file.mimetype) || ['xlsx', 'xls', 'csv'].includes(ext || '')) {
    cb(null, true);
  } else {
    cb(new AppError('Invalid sheet file type. Upload .xlsx, .xls, or .csv', 400));
  }
};

export const sheetUpload = multer({
  storage,
  fileFilter: sheetFileFilter,
  limits: { fileSize: 25 * 1024 * 1024 },
});
