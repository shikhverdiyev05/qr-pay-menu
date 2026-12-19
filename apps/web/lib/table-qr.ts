import { toCanvas } from 'qrcode';

const SIZE = 1000;

/**
 * Draws the code with the venue logo in the middle. Level H survives 30% damage, and the logo
 * with its border covers about 5% of the area.
 */
export async function drawTableQr(url: string, logoUrl: string | null): Promise<string> {
  const canvas = document.createElement('canvas');
  await toCanvas(canvas, url, {
    width: SIZE,
    margin: 4,
    errorCorrectionLevel: logoUrl ? 'H' : 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
  const context = canvas.getContext('2d');
  if (logoUrl && context) {
    const logo = new Image();
    logo.src = logoUrl;
    try {
      await logo.decode();
      const box = canvas.width * 0.22;
      const inner = box * 0.86;
      const scale = Math.min(inner / logo.width, inner / logo.height);
      const [w, h] = [logo.width * scale, logo.height * scale];
      const middle = canvas.width / 2;
      context.fillStyle = '#ffffff';
      context.fillRect(middle - box / 2, middle - box / 2, box, box);
      context.drawImage(logo, middle - w / 2, middle - h / 2, w, h);
    } catch {
      // A code without the logo is still usable.
    }
  }
  return canvas.toDataURL('image/png');
}
