import cloudinary from '../config/cloudinary';
import { Readable } from 'stream';

export const uploadFile = (fileBuffer: Buffer, filename: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { public_id: `documents/${Date.now()}-${filename}` },
      (error, result) => {
        if (error) reject(error);
        else resolve(result!.secure_url);
      }
    );
    const readable = Readable.from(fileBuffer);
    readable.pipe(uploadStream);
  });
};
