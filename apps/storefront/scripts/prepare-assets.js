const fs = require('fs');
const path = require('path');
const sharp = require('../../api/node_modules/sharp');

const img1 = 'C:/Users/beski/.gemini/antigravity-cli/brain/752513d5-26a7-48f4-bd24-ba2df5b303f3/.user_uploaded/uploaded_media_1793630974689.jpg';
const outDir = path.resolve(__dirname, '../public/images');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

async function run() {
  const metadata = await sharp(img1).metadata();
  console.log('Image dimensions:', metadata.width, metadata.height);

  // 1. Hero display (the composite cards, envelope, gift box)
  await sharp(img1)
    .extract({ left: 630, top: 100, width: 990, height: 615 })
    .png()
    .toFile(path.join(outDir, 'hero-cards-gift.png'));

  // 2. Cards category illustration
  await sharp(img1)
    .extract({ left: 350, top: 765, width: 190, height: 160 })
    .png()
    .toFile(path.join(outDir, 'cat-cards.png'));

  // 3. Gifts category illustration
  await sharp(img1)
    .extract({ left: 865, top: 765, width: 195, height: 160 })
    .png()
    .toFile(path.join(outDir, 'cat-gifts.png'));

  // 4. Business category illustration
  await sharp(img1)
    .extract({ left: 1365, top: 765, width: 225, height: 160 })
    .png()
    .toFile(path.join(outDir, 'cat-business.png'));

  // 5. Logo icon
  await sharp(img1)
    .extract({ left: 81, top: 28, width: 33, height: 35 })
    .png()
    .toFile(path.join(outDir, 'logo-icon.png'));

  console.log('Saved all images to', outDir);
}

run().catch(console.error);
