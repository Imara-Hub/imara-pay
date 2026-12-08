// Generates web logo assets from the original PNG. Usage: node logo-assets.cjs <src> <frontendDir>
const sharp = require(require.resolve('sharp', { paths: [process.argv[3]] }));
const path = require('path');
const [, , src, fe] = process.argv;
(async () => {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;

  // 1) White version for dark backgrounds: teal → white, except inside the PAY badge.
  const white = Buffer.from(data);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x > 1320 && y > 395) continue; // PAY badge keeps its gradient + white letters
    const i = (y * W + x) * 4, r = white[i], g = white[i + 1], b = white[i + 2];
    const isTeal = g > r + 25 && b > r + 15; // orange has r >> b, so it is untouched
    if (isTeal) { white[i] = 255; white[i + 1] = 255; white[i + 2] = 255; }
  }

  const out = (p) => path.join(fe, p);
  const trimmed = await sharp(data, { raw: info }).png().trim().toBuffer();
  const trimmedWhite = await sharp(white, { raw: info }).png().trim().toBuffer();
  await sharp(trimmed).resize({ width: 640 }).png({ compressionLevel: 9, palette: true }).toFile(out('public/brand/logo.png'));
  await sharp(trimmedWhite).resize({ width: 640 }).png({ compressionLevel: 9, palette: true }).toFile(out('public/brand/logo-white.png'));

  // 2) Favicon / app icons from the PAY badge.
  const badge = await sharp(src).extract({ left: 1325, top: 398, width: 560, height: 282 }).toBuffer();
  const square = async (size, bg) =>
    sharp({ create: { width: size, height: size, channels: 4, background: bg } })
      .composite([{ input: await sharp(badge).resize({ width: Math.round(size * 0.92) }).toBuffer(), gravity: 'center' }])
      .png();
  await (await square(512, { r: 0, g: 0, b: 0, alpha: 0 })).toFile(out('src/app/icon.png'));
  await (await square(180, { r: 255, g: 255, b: 255, alpha: 1 })).toFile(out('src/app/apple-icon.png'));
  for (const f of ['public/brand/logo.png', 'public/brand/logo-white.png', 'src/app/icon.png', 'src/app/apple-icon.png']) {
    const m = await sharp(out(f)).metadata();
    console.log(f, m.width + 'x' + m.height, require('fs').statSync(out(f)).size + ' bytes');
  }
})();
