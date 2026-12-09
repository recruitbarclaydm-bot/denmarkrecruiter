/**
 * Mobile-hardened client-side image preparation utility.
 * - Converts Apple/mobile .heic / .heif camera photos to JPEG via heic2any (browser-only dynamic import)
 * - Auto-compresses large images (> 2 MB or > maxWidth/maxHeight) to JPEG before upload
 * - Enforces 10 MB maximum file size and allowed document/image formats
 * - Leaves PDFs untouched
 */

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: string;
  maxSizeBytes?: number;
  compressThresholdBytes?: number;
}

export interface CompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  wasCompressed: boolean;
  wasConvertedFromHeic?: boolean;
  reductionPercentage: number;
  badgeText?: string;
}

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_COMPRESS_THRESHOLD_BYTES = 2 * 1024 * 1024; // 2 MB

const SUPPORTED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const SUPPORTED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const isHeicFile = (file: File): boolean => {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return mime === 'image/heic' || mime === 'image/heif' || ext === 'heic' || ext === 'heif';
};

export const isSupportedUploadFile = (file: File): boolean => {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (mime === 'application/pdf' || ext === 'pdf') return true;
  if (SUPPORTED_IMAGE_MIME.has(mime)) return true;
  if (SUPPORTED_EXTENSIONS.has(ext)) return true;
  return false;
};

export const convertHeicToJpeg = async (file: File): Promise<File> => {
  if (typeof window === 'undefined') return file;
  const heic2anyModule = await import('heic2any');
  const heic2any = heic2anyModule.default;
  const converted = await heic2any({
    blob: file,
    toType: 'image/jpeg',
    quality: 0.85,
  });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  const baseName = file.name.replace(/\.(heic|heif)$/i, '');
  return new File([blob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
};

export const compressImageFile = async (
  file: File,
  options?: CompressionOptions
): Promise<CompressionResult> => {
  const originalSize = file.size;
  let workingFile = file;
  let wasConvertedFromHeic = false;

  if (isHeicFile(file)) {
    try {
      workingFile = await convertHeicToJpeg(file);
      wasConvertedFromHeic = true;
    } catch (err) {
      throw new Error(
        err instanceof Error
          ? `Unable to convert HEIC/HEIF photo: ${err.message}`
          : 'Unable to convert HEIC/HEIF photo to JPEG. Please try saving as JPG/PNG.'
      );
    }
  }

  // Leave PDFs & non-image files untouched
  const isImage =
    workingFile.type.startsWith('image/') ||
    /\.(jpe?g|png|webp)$/i.test(workingFile.name);
  if (!isImage) {
    return {
      file: workingFile,
      originalSize,
      compressedSize: workingFile.size,
      wasCompressed: false,
      wasConvertedFromHeic,
      reductionPercentage: 0,
    };
  }

  const maxWidth = options?.maxWidth ?? 1800;
  const maxHeight = options?.maxHeight ?? 2400;
  const quality = options?.quality ?? 0.82;
  const mimeType = options?.mimeType ?? 'image/jpeg';
  const compressThresholdBytes = options?.compressThresholdBytes ?? DEFAULT_COMPRESS_THRESHOLD_BYTES;

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve({
        file: workingFile,
        originalSize,
        compressedSize: workingFile.size,
        wasCompressed: wasConvertedFromHeic,
        wasConvertedFromHeic,
        reductionPercentage: 0,
      });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      resolve({
        file: workingFile,
        originalSize,
        compressedSize: workingFile.size,
        wasCompressed: wasConvertedFromHeic,
        wasConvertedFromHeic,
        reductionPercentage: 0,
      });
    };

    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => {
        resolve({
          file: workingFile,
          originalSize,
          compressedSize: workingFile.size,
          wasCompressed: wasConvertedFromHeic,
          wasConvertedFromHeic,
          reductionPercentage: 0,
        });
      };

      img.onload = () => {
        let width = img.width;
        let height = img.height;
        const needsResize = width > maxWidth || height > maxHeight;
        const exceedsSizeThreshold = workingFile.size > compressThresholdBytes;

        if (!needsResize && !exceedsSizeThreshold && !wasConvertedFromHeic) {
          resolve({
            file: workingFile,
            originalSize,
            compressedSize: workingFile.size,
            wasCompressed: false,
            wasConvertedFromHeic: false,
            reductionPercentage: 0,
          });
          return;
        }

        if (needsResize) {
          const widthRatio = maxWidth / width;
          const heightRatio = maxHeight / height;
          const bestRatio = Math.min(widthRatio, heightRatio);
          width = Math.round(width * bestRatio);
          height = Math.round(height * bestRatio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            file: workingFile,
            originalSize,
            compressedSize: workingFile.size,
            wasCompressed: wasConvertedFromHeic,
            wasConvertedFromHeic,
            reductionPercentage: 0,
          });
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({
                file: workingFile,
                originalSize,
                compressedSize: workingFile.size,
                wasCompressed: wasConvertedFromHeic,
                wasConvertedFromHeic,
                reductionPercentage: 0,
              });
              return;
            }

            if (!wasConvertedFromHeic && blob.size >= workingFile.size && workingFile.size <= compressThresholdBytes) {
              resolve({
                file: workingFile,
                originalSize,
                compressedSize: workingFile.size,
                wasCompressed: false,
                wasConvertedFromHeic: false,
                reductionPercentage: 0,
              });
              return;
            }

            const baseName = workingFile.name.replace(/\.[^.]+$/, '');
            const compressedFile = new File([blob], `${baseName}.jpg`, {
              type: mimeType,
              lastModified: Date.now(),
            });

            const reduction = Math.max(0, Math.round(((originalSize - compressedFile.size) / originalSize) * 100));
            resolve({
              file: compressedFile,
              originalSize,
              compressedSize: compressedFile.size,
              wasCompressed: true,
              wasConvertedFromHeic,
              reductionPercentage: reduction,
              badgeText: `Optimized ${formatFileSize(originalSize)} → ${formatFileSize(compressedFile.size)}`,
            });
          },
          mimeType,
          quality
        );
      };

      img.src = e.target?.result as string;
    };

    reader.readAsDataURL(workingFile);
  });
};

export const prepareUploadFile = async (
  file: File,
  options?: CompressionOptions
): Promise<CompressionResult> => {
  const maxBytes = options?.maxSizeBytes ?? MAX_UPLOAD_SIZE_BYTES;
  if (!isSupportedUploadFile(file)) {
    throw new Error(
      `Unsupported file format ("${file.name}"). Upload PDF, JPG, PNG, WEBP, or HEIC/HEIF.`
    );
  }
  if (file.size > maxBytes) {
    throw new Error(
      `File "${file.name}" (${formatFileSize(file.size)}) exceeds the ${formatFileSize(maxBytes)} limit.`
    );
  }

  const result = await compressImageFile(file, options);
  if (result.file.size > maxBytes) {
    throw new Error(
      `Processed file "${result.file.name}" still exceeds the ${formatFileSize(maxBytes)} limit.`
    );
  }
  return result;
};
