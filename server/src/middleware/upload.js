import multer from 'multer';

const ALLOWED_PRINT_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function detectImageExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

export function createUploadMiddleware(config) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.maxUploadBytes,
      files: 1,
      fields: 10
    },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_PRINT_MIMES.has(file.mimetype)) {
        return cb(new Error('Invalid file type. Only PDF, JPG, and PNG are allowed.'));
      }
      return cb(null, true);
    }
  });

  return (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: `File too large. Max ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB allowed.`
          });
        }
        return res.status(400).json({ error: err.message || 'Invalid file upload.' });
      }
      return next();
    });
  };
}

export function createPublicImageUploadMiddleware(config) {
  const maxBytes = config.maxImageUploadBytes || 5 * 1024 * 1024;
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
      fields: 4
    },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
        return cb(new Error('Invalid image type. Only JPG, PNG, and WebP are allowed.'));
      }
      return cb(null, true);
    }
  });

  return (req, res, next) => {
    upload.single('image')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: `Image too large. Max ${Math.round(maxBytes / (1024 * 1024))} MB allowed.`
          });
        }
        return res.status(400).json({ error: err.message || 'Invalid image upload.' });
      }
      return next();
    });
  };
}
