import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import express, { type RequestHandler } from 'express';
import sharp from 'sharp';
import { env } from '../config/env';
import { AppError, notFound } from './errors';

const FOLDER = resolve(env.UPLOAD_DIR);
const URL_PREFIX = '/api/v1/public/images/';
const NAME = /^[0-9a-f-]{36}\.webp$/;

export const imageBody = express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp'],
  limit: '5mb',
});

/**
 * Re-encodes the upload, which drops metadata such as the GPS position and anything hidden in the
 * file. The name is random, so nothing from the client reaches the disk path.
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
  await mkdir(FOLDER, { recursive: true });
  await writeFile(resolve(FOLDER, name), output);
  return URL_PREFIX + name;
}

export async function deleteImage(url: string | null | undefined): Promise<void> {
  const name = url?.startsWith(URL_PREFIX) ? url.slice(URL_PREFIX.length) : '';
  if (NAME.test(name)) await rm(resolve(FOLDER, name), { force: true });
}

export const sendImage: RequestHandler<{ name: string }> = (req, res, next) => {
  const { name } = req.params;
  if (!NAME.test(name)) throw notFound();
  // A changed picture gets a new name, so the old one can be cached forever.
  res.sendFile(name, { root: FOLDER, maxAge: '365d', immutable: true }, (err) => {
    if (err && !res.headersSent) next(notFound());
  });
};
