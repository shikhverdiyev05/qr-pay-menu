import { mkdir, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { tableQrPath } from '@qrpay/shared';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { connectDb } from './config/db';
import { backfillTableAddresses } from './migrations';
import { Table, Venue } from './models';

// Usage: pnpm qr [--venue=demo-coffee] [--url=https://menu.example.com]
const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

/** A phone cannot open "localhost", so the default is this computer's address on the Wi-Fi. */
function lanUrl(): string {
  const addresses = Object.entries(networkInterfaces())
    .filter(([name]) => !/vethernet|wsl|docker|virtualbox|vmware|hyper-v|tailscale|vpn/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
  const address = addresses.find((a) => a.startsWith('192.168.')) ?? addresses[0];
  return `http://${address ?? 'localhost'}:3000`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const slug = arg('venue') ?? 'demo-coffee';
const baseUrl = (arg('url') ?? lanUrl()).replace(/\/+$/, '');
const folder = join(import.meta.dirname, '../../../qr-codes', slug.replace(/[^a-z0-9-]/g, ''));

await connectDb();
try {
  const venue = await Venue.findOne({ slug });
  if (!venue) throw new Error(`Venue "${slug}" not found. Run "pnpm seed" first`);
  // Tables from before the /masa/<number>/<code> address get theirs first.
  await backfillTableAddresses();
  const tables = await Table.find({ venueId: venue._id, isActive: true })
    .sort({ number: 1, name: 1 })
    .collation({ locale: 'en', numericOrdering: true });

  await mkdir(folder, { recursive: true });
  const cards: string[] = [];
  for (const table of tables) {
    const url = `${baseUrl}${tableQrPath({ number: table.number ?? 0, code: table.code ?? '' })}`;
    const file = `${table.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.png`;
    await QRCode.toFile(join(folder, file), url, { width: 800, errorCorrectionLevel: 'M' });
    cards.push(
      `<a href="${escapeHtml(url)}"><img src="${encodeURIComponent(file)}" alt=""><b>${escapeHtml(table.name)}</b></a>`,
    );
    console.log(`${table.name}: ${url}`);
  }
  await writeFile(
    join(folder, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>${escapeHtml(venue.name)} QR</title>
<style>body{font:20px system-ui;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:24px;margin:24px;background:#fff}
a{display:grid;justify-items:center;color:#111;text-decoration:none;border:1px solid #ccc;border-radius:12px;padding:16px;break-inside:avoid}img{width:100%}</style>
<h1 style="grid-column:1/-1;margin:0">${escapeHtml(venue.name)}</h1>${cards.join('\n')}`,
  );
  console.log(`\nSaved to ${folder}. Open index.html to see or print all codes.`);
} finally {
  await mongoose.disconnect();
}
