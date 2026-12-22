import { randomUUID } from 'node:crypto';
import express, { type RequestHandler } from 'express';
import sharp from 'sharp';
import { Image } from '../models';
import { AppError, notFound } from './errors';

const URL_PREFIX = '/api/v1/public/images/';
const NAME = /^[0-9a-f-]{36}\.webp$/;

export const imageBody = express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp'],
  limit: '5mb',
});

/**
 * Re-encodes the upload, which drops metadata such as the GPS position and anything hidden in the
 * file. The name is random, so nothing from the client chooses where the picture is stored.
 */
export async function saveImage(body: unknown, maxSize: number): Promise<string> {
  const invalid = new AppError(400, 'INVALID_IMAGE', 'Upload a JPEG, PNG or WebP image');
  if (!Buffer.isBuffer(body) || body.length === 0) throw invalid;
  let output: Buffer;
  try {
    const image = sharp(body, { limitInputPixels: 40_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) throw invalid;
    output = await image
      .rotate()
      .resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw invalid;
  }
  const name = `${randomUUID()}.webp`;
  await Image.create({ _id: name, data: output });
  return URL_PREFIX + name;
}

export async function deleteImage(url: string | null | undefined): Promise<void> {
  const name = url?.startsWith(URL_PREFIX) ? url.slice(URL_PREFIX.length) : '';
  if (NAME.test(name)) await Image.deleteOne({ _id: name });
}

export const sendImage: RequestHandler<{ name: string }> = async (req, res) => {
  const { name } = req.params;
  if (!NAME.test(name)) throw notFound();
  // Not lean: the hydrated document holds a Buffer, a lean one the driver's Binary.
  const image = await Image.findById(name, { data: 1 });
  if (!image) throw notFound();
  // A changed picture gets a new name, so the old one can be cached forever.
  res
    .set('cache-control', 'public, max-age=31536000, immutable')
    .type('image/webp')
    .send(image.data);
};
