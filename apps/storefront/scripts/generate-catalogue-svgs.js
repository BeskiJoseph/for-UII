const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, '..', 'public', 'images');
const cardsDir = path.join(publicDir, 'cards');
const giftsDir = path.join(publicDir, 'gifts');
const bizDir = path.join(publicDir, 'business');

[cardsDir, giftsDir, bizDir].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// Helper to write SVG
function writeSvg(filePath, content) {
  fs.writeFileSync(filePath, content.trim(), 'utf8');
}

// 1. Thanksgiving: Feeling Grateful For You
writeSvg(path.join(cardsDir, 'grateful-for-you.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#FBF7EE" />
  <rect x="2" y="2" width="396" height="556" rx="6" stroke="#E5DEC9" stroke-width="2" />
  <!-- subtle paper texture gradient -->
  <radialGradient id="paperGlow" cx="50%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.8"/>
    <stop offset="100%" stop-color="#F4ECE1" stop-opacity="0.2"/>
  </radialGradient>
  <rect width="400" height="560" rx="8" fill="url(#paperGlow)" />
  
  <!-- Typographic Stack in pastel tones like reference -->
  <text x="200" y="140" text-anchor="middle" font-family="'Georgia', serif" font-size="38" font-style="italic" fill="#5F9EA0" letter-spacing="2">feeling</text>
  <text x="200" y="210" text-anchor="middle" font-family="'Georgia', serif" font-size="44" font-weight="bold" fill="#D97757" letter-spacing="3">so very</text>
  <text x="200" y="285" text-anchor="middle" font-family="'Georgia', serif" font-size="48" font-weight="bold" fill="#DAA520" letter-spacing="2">grateful</text>
  <text x="200" y="360" text-anchor="middle" font-family="'Georgia', serif" font-size="42" font-style="italic" fill="#C27D60" letter-spacing="2">for you</text>

  <!-- Small delicate botanical motif -->
  <path d="M185 410 C195 395 205 395 215 410 C205 405 195 405 185 410Z" fill="#8FBC8F"/>
  <circle cx="200" cy="425" r="3" fill="#D97757"/>
  <line x1="150" y1="425" x2="190" y2="425" stroke="#E0D2C2" stroke-width="1.5"/>
  <line x1="210" y1="425" x2="250" y2="425" stroke="#E0D2C2" stroke-width="1.5"/>
</svg>
`);

// 2. Thanksgiving Turkey (horizontal)
writeSvg(path.join(cardsDir, 'thanksgiving-turkey.svg'), `
<svg width="560" height="400" viewBox="0 0 560 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="560" height="400" rx="8" fill="#B5A642" />
  <rect x="12" y="12" width="536" height="376" rx="4" fill="#A89838" stroke="#8E7F28" stroke-width="2" />
  
  <!-- Floral folk art border -->
  <g fill="#4A6B82">
    <circle cx="40" cy="40" r="12"/>
    <circle cx="520" cy="40" r="12"/>
    <circle cx="40" cy="360" r="12"/>
    <circle cx="520" cy="360" r="12"/>
  </g>
  <g fill="#DA8A67">
    <circle cx="40" cy="40" r="6"/>
    <circle cx="520" cy="40" r="6"/>
    <circle cx="40" cy="360" r="6"/>
    <circle cx="520" cy="360" r="6"/>
  </g>

  <!-- Turkey Illustration -->
  <g transform="translate(180, 70)">
    <!-- Fan Tail -->
    <path d="M100 180 C-40 180 -40 20 100 20 C240 20 240 180 100 180 Z" fill="#6B5344" />
    <path d="M100 175 C-10 175 -10 40 100 40 C210 40 210 175 100 175 Z" fill="#8B6B55" />
    <path d="M100 170 C20 170 20 60 100 60 C180 60 180 170 100 170 Z" fill="#D9822B" />
    <!-- Feather stripes -->
    <path d="M100 180 L30 40 M100 180 L60 30 M100 180 L100 20 M100 180 L140 30 M100 180 L170 40" stroke="#FFF5E4" stroke-width="3" stroke-dasharray="4 6"/>
    
    <!-- Body -->
    <ellipse cx="100" cy="180" rx="45" ry="50" fill="#3E2723" />
    <!-- Wing -->
    <path d="M85 160 C70 180 80 210 115 200 C110 175 100 160 85 160 Z" fill="#D9822B" />
    <!-- Neck & Head -->
    <path d="M60 195 C45 160 55 120 70 115 C80 110 85 130 80 150 Z" fill="#8B2500" />
    <circle cx="68" cy="122" r="10" fill="#C0392B" />
    <polygon points="58,124 45,127 58,131" fill="#F39C12" />
    <circle cx="66" cy="120" r="2.5" fill="#FFFFFF" />
    <circle cx="65" cy="120" r="1.2" fill="#000000" />
  </g>
</svg>
`);

// 3. Happy Thanksgiving Cheers
writeSvg(path.join(cardsDir, 'happy-thanksgiving-cheers.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#C2593F" />
  <!-- Confetti stars -->
  <g fill="#FBD5AB" opacity="0.7">
    <circle cx="60" cy="80" r="4"/><circle cx="340" cy="110" r="5"/><circle cx="120" cy="190" r="3"/>
    <circle cx="310" cy="240" r="4"/><circle cx="80" cy="300" r="4"/>
  </g>
  <text x="200" y="80" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-weight="bold" fill="#FFFFFF" letter-spacing="3">HAPPY</text>
  <text x="200" y="115" text-anchor="middle" font-family="'Georgia', serif" font-size="24" font-weight="bold" fill="#FBD5AB" letter-spacing="4">THANKSGIVING</text>

  <!-- Cheering hands & glasses -->
  <g transform="translate(60, 200)">
    <!-- Wine glass -->
    <path d="M80 120 C80 160 110 160 110 120 Z" fill="#900C3F" opacity="0.8"/>
    <line x1="95" y1="160" x2="95" y2="200" stroke="#E0D2C2" stroke-width="4"/>
    <line x1="80" y1="200" x2="110" y2="200" stroke="#E0D2C2" stroke-width="4"/>

    <!-- Champagne flute -->
    <path d="M140 100 L140 150 C140 165 155 165 155 150 L155 100 Z" fill="#F7DC6F" opacity="0.9"/>
    <line x1="148" y1="165" x2="148" y2="200" stroke="#E0D2C2" stroke-width="4"/>
    <line x1="135" y1="200" x2="160" y2="200" stroke="#E0D2C2" stroke-width="4"/>

    <!-- Pie plate held high -->
    <ellipse cx="210" cy="150" rx="35" ry="10" fill="#E5E7E9"/>
    <path d="M185 148 L210 110 L235 148 Z" fill="#E67E22"/>
    <circle cx="210" cy="110" r="6" fill="#FFFFFF"/>
  </g>
</svg>
`);

// 4. Pie Showdown
writeSvg(path.join(cardsDir, 'pie-showdown.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#FBF5EE" />
  <rect x="20" y="20" width="360" height="520" rx="4" stroke="#E2D4C3" stroke-width="1.5" stroke-dasharray="6 4"/>
  <text x="200" y="80" text-anchor="middle" font-family="'Georgia', serif" font-size="16" letter-spacing="3" fill="#6E5D4F">IT'S TIME FOR</text>
  <text x="200" y="115" text-anchor="middle" font-family="'Georgia', serif" font-size="20" font-weight="bold" fill="#3D2E24">THE MOST ANTICIPATED</text>
  
  <!-- Pies -->
  <g transform="translate(60, 180)">
    <!-- Pecan Pie slice -->
    <path d="M40 140 L100 80 L130 140 Z" fill="#5D4037" />
    <ellipse cx="85" cy="140" rx="45" ry="12" fill="#D7CCC8" />
    <circle cx="85" cy="100" r="8" fill="#F5F5F5" />
    <text x="85" y="180" text-anchor="middle" font-family="'Georgia', serif" font-size="14" font-weight="bold" fill="#5D4037">PECAN</text>

    <!-- VS badge -->
    <circle cx="140" cy="110" r="16" fill="#D97757"/>
    <text x="140" y="115" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="#FFFFFF">VS</text>

    <!-- Pumpkin Pie slice -->
    <path d="M150 140 L180 80 L240 140 Z" fill="#E67E22" />
    <ellipse cx="195" cy="140" rx="45" ry="12" fill="#EDBB99" />
    <circle cx="195" cy="100" r="8" fill="#F5F5F5" />
    <text x="195" y="180" text-anchor="middle" font-family="'Georgia', serif" font-size="14" font-weight="bold" fill="#B9770E">PUMPKIN</text>
  </g>

  <text x="200" y="470" text-anchor="middle" font-family="'Georgia', serif" font-size="22" font-weight="bold" fill="#C0392B" letter-spacing="1">SHOWDOWN OF THE YEAR</text>
</svg>
`);

// 5. Wonderful time
writeSvg(path.join(cardsDir, 'wonderful-time.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#8F9E6C" />
  <g transform="translate(80, 80)">
    <circle cx="120" cy="50" r="40" fill="#D97757"/>
    <text x="120" y="140" text-anchor="middle" font-family="'Georgia', serif" font-size="34" font-style="italic" fill="#FFFFFF">it's the most</text>
    <text x="120" y="185" text-anchor="middle" font-family="'Georgia', serif" font-size="32" font-weight="bold" fill="#FDF3E3">wonderful</text>
    <text x="120" y="225" text-anchor="middle" font-family="'Georgia', serif" font-size="30" font-style="italic" fill="#FFFFFF">time of the</text>
    <text x="120" y="280" text-anchor="middle" font-family="'Georgia', serif" font-size="50" font-weight="bold" fill="#FAD02C">year</text>
  </g>
</svg>
`);

// 6. Give thanks
writeSvg(path.join(cardsDir, 'give-thanks.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#FFFBF5" />
  <ellipse cx="200" cy="260" rx="90" ry="110" fill="#FCEBD9" />
  <circle cx="200" cy="180" r="40" fill="#8B4513" />
  <!-- Pilgrim hat -->
  <polygon points="175,150 225,150 215,100 185,100" fill="#2C3E50" />
  <rect x="165" y="145" width="70" height="8" rx="2" fill="#2C3E50" />
  <rect x="185" y="137" width="30" height="8" fill="#F39C12" />
  <text x="200" y="460" text-anchor="middle" font-family="'Georgia', serif" font-size="38" font-style="italic" fill="#B55233" letter-spacing="2">GIVE thanks</text>
</svg>
`);

// 7. Thankful Wreath
writeSvg(path.join(cardsDir, 'thankful-wreath.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#1C2321" />
  <!-- Autumn Wreath -->
  <circle cx="200" cy="280" r="120" stroke="#8D5B4C" stroke-width="4" stroke-dasharray="10 8" opacity="0.6"/>
  <circle cx="200" cy="160" r="16" fill="#F39C12"/>
  <circle cx="280" cy="200" r="14" fill="#E74C3C"/>
  <circle cx="310" cy="290" r="18" fill="#F39C12"/>
  <circle cx="270" cy="370" r="14" fill="#E67E22"/>
  <circle cx="130" cy="370" r="16" fill="#E74C3C"/>
  <circle cx="90" cy="280" r="18" fill="#F1C40F"/>
  <circle cx="120" cy="200" r="14" fill="#D35400"/>
  
  <text x="200" y="260" text-anchor="middle" font-family="'Georgia', serif" font-size="36" font-style="italic" fill="#F5EBE6">thankful</text>
  <text x="200" y="300" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-style="italic" fill="#F39C12">for</text>
  <text x="200" y="345" text-anchor="middle" font-family="'Georgia', serif" font-size="44" font-weight="bold" fill="#F5EBE6">YOU</text>
</svg>
`);

// 8. Botanical Birthday
writeSvg(path.join(cardsDir, 'birthday-botanical.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#F9F6F0" />
  <rect x="25" y="25" width="350" height="510" rx="4" stroke="#E3DAC9" stroke-width="1.5" />
  <!-- Floral illustration -->
  <g transform="translate(100, 100)">
    <path d="M100 240 C100 160 70 120 40 80" stroke="#7A8B7B" stroke-width="3" fill="none"/>
    <path d="M100 240 C100 150 130 110 160 70" stroke="#7A8B7B" stroke-width="3" fill="none"/>
    <circle cx="40" cy="80" r="14" fill="#E2847A"/>
    <circle cx="160" cy="70" r="16" fill="#E8B4B8"/>
    <circle cx="100" cy="50" r="12" fill="#D4AF37"/>
  </g>
  <text x="200" y="420" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-weight="bold" fill="#2C3E50">HAPPY BIRTHDAY</text>
  <text x="200" y="455" text-anchor="middle" font-family="'Georgia', serif" font-size="16" font-style="italic" fill="#7A8B7B">wishing you all things bright</text>
</svg>
`);

// 9. Balloon animal parade
writeSvg(path.join(cardsDir, 'birthday-balloon.svg'), `
<svg width="560" height="400" viewBox="0 0 560 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="560" height="400" rx="8" fill="#FFF5F2" />
  <text x="280" y="80" text-anchor="middle" font-family="'Georgia', serif" font-size="34" font-weight="bold" fill="#E06D53">LET'S CELEBRATE!</text>
  <!-- Balloon Dog -->
  <g transform="translate(200, 140)">
    <ellipse cx="60" cy="60" rx="35" ry="25" fill="#5DADE2" />
    <circle cx="30" cy="40" r="15" fill="#5DADE2" />
    <ellipse cx="15" cy="25" rx="10" ry="18" fill="#3498DB" />
    <rect x="35" y="80" width="12" height="45" rx="6" fill="#5DADE2" />
    <rect x="75" y="80" width="12" height="45" rx="6" fill="#5DADE2" />
    <line x1="95" y1="50" x2="120" y2="25" stroke="#3498DB" stroke-width="8" stroke-linecap="round"/>
  </g>
</svg>
`);

// 10. Milestone Gold
writeSvg(path.join(cardsDir, 'birthday-milestone.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#152238" />
  <rect x="20" y="20" width="360" height="520" rx="4" stroke="#D4AF37" stroke-width="2" />
  <text x="200" y="160" text-anchor="middle" font-family="'Georgia', serif" font-size="18" letter-spacing="4" fill="#D4AF37">CHEERS TO</text>
  <text x="200" y="280" text-anchor="middle" font-family="'Georgia', serif" font-size="96" font-weight="bold" fill="#FFF8DC">50</text>
  <text x="200" y="340" text-anchor="middle" font-family="'Georgia', serif" font-size="24" letter-spacing="3" fill="#D4AF37">WONDERFUL YEARS</text>
</svg>
`);

// 11. Linen Calligraphy Thank you
writeSvg(path.join(cardsDir, 'thank-you-linen.svg'), `
<svg width="560" height="400" viewBox="0 0 560 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="560" height="400" rx="8" fill="#FAF6F0" />
  <rect x="25" y="25" width="510" height="350" rx="4" stroke="#E6DAC8" stroke-width="1.5" />
  <text x="280" y="195" text-anchor="middle" font-family="'Georgia', serif" font-size="64" font-style="italic" fill="#B55233">Thank You</text>
  <text x="280" y="245" text-anchor="middle" font-family="'Georgia', serif" font-size="16" letter-spacing="4" fill="#8C7E72">SO VERY MUCH</text>
</svg>
`);

// 12. Sunburst thinking of you
writeSvg(path.join(cardsDir, 'thinking-sunburst.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#FBF5EE" />
  <!-- Radiant Sun -->
  <g transform="translate(200, 200)">
    <circle cx="0" cy="0" r="50" fill="#F4D03F" />
    <path d="M0 -70 L0 -90 M50 -50 L65 -65 M70 0 L90 0 M50 50 L65 65 M0 70 L0 90 M-50 50 L-65 65 M-70 0 L-90 0 M-50 -50 L-65 -65" stroke="#E67E22" stroke-width="4" stroke-linecap="round"/>
  </g>
  <text x="200" y="380" text-anchor="middle" font-family="'Georgia', serif" font-size="32" font-style="italic" fill="#873600">thinking of you</text>
  <text x="200" y="420" text-anchor="middle" font-family="'Georgia', serif" font-size="16" letter-spacing="2" fill="#B9770E">SENDING WARMTH &amp; LIGHT</text>
</svg>
`);

// 13. Sympathy eucalyptus
writeSvg(path.join(cardsDir, 'sympathy-eucalyptus.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#F9F8F6" />
  <g transform="translate(200, 160)">
    <line x1="0" y1="0" x2="0" y2="120" stroke="#7A8B7B" stroke-width="2"/>
    <ellipse cx="-20" cy="30" rx="18" ry="12" fill="#A2B29F" />
    <ellipse cx="20" cy="50" rx="18" ry="12" fill="#A2B29F" />
    <ellipse cx="-22" cy="70" rx="18" ry="12" fill="#8F9E8B" />
    <ellipse cx="22" cy="90" rx="18" ry="12" fill="#8F9E8B" />
  </g>
  <text x="200" y="370" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-style="italic" fill="#4A5568">With Deepest Sympathy</text>
  <text x="200" y="410" text-anchor="middle" font-family="'Georgia', serif" font-size="15" fill="#718096">holding you close in our thoughts</text>
</svg>
`);

// 14. Wedding Arch
writeSvg(path.join(cardsDir, 'wedding-arch.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#FCFAF7" />
  <path d="M80 480 L80 180 A120 120 0 0 1 320 180 L320 480" stroke="#C5A059" stroke-width="2" fill="none"/>
  <text x="200" y="240" text-anchor="middle" font-family="'Georgia', serif" font-size="14" letter-spacing="4" fill="#7F7162">PLEASE JOIN US FOR THE WEDDING OF</text>
  <text x="200" y="290" text-anchor="middle" font-family="'Georgia', serif" font-size="34" font-weight="bold" fill="#2C2723">Clara &amp; Julian</text>
  <text x="200" y="340" text-anchor="middle" font-family="'Georgia', serif" font-size="15" letter-spacing="3" fill="#C5A059">OCTOBER 24, 2026</text>
</svg>
`);

// 15. Baby Shower Woodland
writeSvg(path.join(cardsDir, 'baby-shower-woodland.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#F5F9F6" />
  <circle cx="200" cy="180" r="70" fill="#E8F1EC"/>
  <!-- Baby Deer silhouette -->
  <ellipse cx="200" cy="190" rx="30" ry="25" fill="#B5724D" />
  <circle cx="180" cy="165" r="16" fill="#B5724D" />
  <circle cx="175" cy="150" r="6" fill="#D48A60" />
  <text x="200" y="330" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-weight="bold" fill="#3D5A47">Oh Boy!</text>
  <text x="200" y="370" text-anchor="middle" font-family="'Georgia', serif" font-size="18" font-style="italic" fill="#738F7D">Join us for a Baby Shower</text>
</svg>
`);

// 16. Christmas Pines
writeSvg(path.join(cardsDir, 'christmas-pines.svg'), `
<svg width="560" height="400" viewBox="0 0 560 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="560" height="400" rx="8" fill="#1C3124" />
  <!-- Pine trees silhouette -->
  <polygon points="120,240 80,320 160,320" fill="#294B37"/>
  <polygon points="200,200 150,320 250,320" fill="#3A634A"/>
  <polygon points="280,180 220,320 340,320" fill="#294B37"/>
  <polygon points="360,210 310,320 410,320" fill="#3A634A"/>
  <polygon points="440,240 400,320 480,320" fill="#294B37"/>
  <text x="280" y="100" text-anchor="middle" font-family="'Georgia', serif" font-size="38" font-weight="bold" fill="#F4EBD9" letter-spacing="4">PEACE &amp; JOY</text>
  <text x="280" y="140" text-anchor="middle" font-family="'Georgia', serif" font-size="16" letter-spacing="5" fill="#D4AF37">MERRY CHRISTMAS</text>
</svg>
`);

// 17. Diwali Diya
writeSvg(path.join(cardsDir, 'diwali-diya.svg'), `
<svg width="400" height="560" viewBox="0 0 400 560" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="560" rx="8" fill="#4A154B" />
  <!-- Glowing Diya -->
  <g transform="translate(200, 260)">
    <ellipse cx="0" cy="40" rx="70" ry="25" fill="#C0392B" />
    <ellipse cx="0" cy="35" rx="55" ry="18" fill="#E67E22" />
    <!-- Flame -->
    <path d="M0 -30 C-20 10 0 25 0 25 C0 25 20 10 0 -30 Z" fill="#F1C40F" />
    <path d="M0 -15 C-10 10 0 20 0 20 C0 20 10 10 0 -15 Z" fill="#E74C3C" />
  </g>
  <text x="200" y="130" text-anchor="middle" font-family="'Georgia', serif" font-size="34" font-weight="bold" fill="#F9E79F" letter-spacing="3">HAPPY DIWALI</text>
  <text x="200" y="170" text-anchor="middle" font-family="'Georgia', serif" font-size="16" letter-spacing="2" fill="#F5B7B1">MAY LIGHT ILLUMINATE YOUR PATH</text>
</svg>
`);

// GIFTS
writeSvg(path.join(giftsDir, 'stationery-box.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#F6EFE6" />
  <!-- Box lid -->
  <rect x="70" y="60" width="360" height="280" rx="8" fill="#DFD2C0" stroke="#C5B5A0" stroke-width="2" />
  <!-- Stationery cards stack inside -->
  <rect x="110" y="90" width="280" height="190" rx="4" fill="#FFFFFF" stroke="#E8DFD1" />
  <rect x="115" y="95" width="270" height="180" rx="4" fill="#FDFCFA" />
  <text x="250" y="170" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-style="italic" fill="#B55233">A. M.</text>
  <line x1="210" y1="185" x2="290" y2="185" stroke="#B55233" stroke-width="1.5" />
  <!-- Terracotta ribbon -->
  <rect x="235" y="60" width="30" height="280" fill="#B55233" />
  <!-- Brass Wax Seal -->
  <circle cx="250" cy="200" r="28" fill="#C5A059" />
  <circle cx="250" cy="200" r="22" stroke="#9A7B38" stroke-width="2" />
  <text x="250" y="208" text-anchor="middle" font-family="'Georgia', serif" font-size="20" font-weight="bold" fill="#FFFFFF">M</text>
</svg>
`);

writeSvg(path.join(giftsDir, 'ceramic-mug.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#FBF7EE" />
  <!-- Mug silhouette -->
  <g transform="translate(180, 90)">
    <!-- Handle -->
    <path d="M120 40 C170 40 170 160 120 160" stroke="#C06C47" stroke-width="18" fill="none" stroke-linecap="round"/>
    <!-- Mug Body -->
    <rect x="10" y="20" width="120" height="170" rx="16" fill="#F4EAE0" stroke="#DDD1C1" stroke-width="2"/>
    <!-- Terracotta dipped bottom -->
    <path d="M10 120 L130 120 L130 174 A16 16 0 0 1 114 190 L26 190 A16 16 0 0 1 10 174 Z" fill="#C06C47" />
    <circle cx="70" cy="70" r="16" fill="#E6D3C1" opacity="0.6"/>
  </g>
</svg>
`);

writeSvg(path.join(giftsDir, 'comfort-box.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#F4F1EA" />
  <rect x="60" y="60" width="380" height="280" rx="12" fill="#E8DEC9" />
  <!-- Coffee bag -->
  <rect x="90" y="100" width="90" height="140" rx="4" fill="#2E3A2F" />
  <text x="135" y="170" text-anchor="middle" font-family="'Georgia', serif" font-size="12" fill="#D4AF37">ROAST CO.</text>
  <!-- Candle -->
  <ellipse cx="250" cy="160" rx="40" ry="20" fill="#FDFEFE" />
  <rect x="210" y="160" width="80" height="80" fill="#FDFEFE" />
  <text x="250" y="210" text-anchor="middle" font-family="sans-serif" font-size="10" letter-spacing="2" fill="#888">LAVENDER</text>
  <!-- Brass spoon -->
  <line x1="330" y1="100" x2="370" y2="240" stroke="#D4AF37" stroke-width="8" stroke-linecap="round"/>
  <circle cx="330" cy="100" r="14" fill="#D4AF37"/>
</svg>
`);

writeSvg(path.join(giftsDir, 'leather-journal.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#FBF5EE" />
  <!-- Leather book -->
  <rect x="130" y="60" width="240" height="280" rx="8" fill="#8B4513" stroke="#68330D" stroke-width="3" />
  <!-- Spine edge -->
  <line x1="155" y1="60" x2="155" y2="340" stroke="#5A2C0B" stroke-width="4"/>
  <!-- Gold monogram -->
  <text x="250" y="200" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-weight="bold" fill="#D4AF37">E • R</text>
  <!-- Ribbon bookmark -->
  <path d="M220 330 L220 370 L230 360 L240 370 L240 330 Z" fill="#B55233" />
</svg>
`);

writeSvg(path.join(giftsDir, 'brass-pen.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#FBF7EE" />
  <g transform="translate(100, 190) rotate(-15)">
    <rect x="0" y="0" width="300" height="18" rx="4" fill="#D4AF37" stroke="#B89325" stroke-width="2"/>
    <polygon points="300,0 330,9 300,18" fill="#9A7B1C"/>
    <rect x="60" y="-2" width="40" height="4" fill="#B89325"/>
  </g>
</svg>
`);

writeSvg(path.join(giftsDir, 'botanical-frame.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#FAF6EE" />
  <line x1="250" y1="40" x2="200" y2="90" stroke="#C5A059" stroke-width="2"/>
  <line x1="250" y1="40" x2="300" y2="90" stroke="#C5A059" stroke-width="2"/>
  <rect x="150" y="90" width="200" height="250" rx="4" fill="#FFFFFF" stroke="#C5A059" stroke-width="6"/>
  <!-- Pressed plant inside -->
  <path d="M250 300 C250 200 230 180 210 140" stroke="#5D7A68" stroke-width="3" fill="none"/>
  <circle cx="210" cy="140" r="8" fill="#9B59B6"/>
  <circle cx="225" cy="165" r="7" fill="#9B59B6"/>
</svg>
`);

writeSvg(path.join(giftsDir, 'wooden-game.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#F6F4EB" />
  <rect x="100" y="90" width="90" height="90" rx="10" fill="#DEB887" stroke="#C49B68" stroke-width="3"/>
  <circle cx="145" cy="135" r="22" fill="#E67E22"/>
  <rect x="210" y="90" width="90" height="90" rx="10" fill="#DEB887" stroke="#C49B68" stroke-width="3"/>
  <circle cx="255" cy="135" r="22" fill="#27AE60"/>
  <rect x="320" y="90" width="90" height="90" rx="10" fill="#DEB887" stroke="#C49B68" stroke-width="3"/>
  <circle cx="365" cy="135" r="22" fill="#2980B9"/>
</svg>
`);

writeSvg(path.join(giftsDir, 'beeswax-candles.svg'), `
<svg width="500" height="400" viewBox="0 0 500 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="400" rx="8" fill="#FBF7EE" />
  <rect x="200" y="120" width="30" height="200" fill="#E5B942" stroke="#CCA033" stroke-width="2"/>
  <path d="M215 120 C210 100 215 85 215 85 C215 85 220 100 215 120 Z" fill="#F39C12"/>
  <rect x="270" y="150" width="30" height="170" fill="#E5B942" stroke="#CCA033" stroke-width="2"/>
  <path d="M285 150 C280 130 285 115 285 115 C285 115 290 130 285 150 Z" fill="#F39C12"/>
</svg>
`);

// BUSINESS PRODUCTS
writeSvg(path.join(bizDir, 'cotton-cards.svg'), `
<svg width="500" height="350" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="350" rx="8" fill="#F4EFE6" />
  <!-- Business card mockup -->
  <rect x="80" y="60" width="340" height="210" rx="6" fill="#FAF8F5" stroke="#DDD2C2" stroke-width="2"/>
  <text x="130" y="130" font-family="'Georgia', serif" font-size="24" font-weight="bold" fill="#1A1F2C">AURA DESIGN CO.</text>
  <text x="130" y="160" font-family="sans-serif" font-size="12" letter-spacing="3" fill="#B55233">ARCHITECTURAL STUDIO</text>
  <line x1="130" y1="180" x2="370" y2="180" stroke="#E5DEC9" stroke-width="1"/>
  <text x="130" y="210" font-family="sans-serif" font-size="11" fill="#6B7280">hello@auradesign.co · +1 (555) 234-8901</text>
</svg>
`);

writeSvg(path.join(bizDir, 'automated-birthday.svg'), `
<svg width="500" height="350" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="350" rx="8" fill="#FBF7EE" />
  <rect x="100" y="50" width="300" height="220" rx="6" fill="#FFFFFF" stroke="#E5DEC9" stroke-width="2"/>
  <text x="250" y="120" text-anchor="middle" font-family="'Georgia', serif" font-size="22" font-weight="bold" fill="#B55233">HAPPY TEAM BIRTHDAY</text>
  <text x="250" y="160" text-anchor="middle" font-family="'Georgia', serif" font-size="14" font-style="italic" fill="#5F6574">Thank you for making our team extraordinary!</text>
  <!-- Real signature line -->
  <path d="M180 210 Q210 195 240 215 T290 205" stroke="#1E232E" stroke-width="2" fill="none"/>
  <text x="250" y="235" text-anchor="middle" font-family="sans-serif" font-size="10" letter-spacing="1" fill="#999">ALEX CHEN, FOUNDER</text>
</svg>
`);

writeSvg(path.join(bizDir, 'client-thank-you.svg'), `
<svg width="500" height="350" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="350" rx="8" fill="#1C232E" />
  <rect x="70" y="45" width="360" height="240" rx="6" fill="#242D3B" stroke="#3A475A" stroke-width="2"/>
  <circle cx="250" cy="120" r="28" stroke="#D4AF37" stroke-width="2"/>
  <text x="250" y="128" text-anchor="middle" font-family="'Georgia', serif" font-size="22" font-weight="bold" fill="#D4AF37">MM</text>
  <text x="250" y="190" text-anchor="middle" font-family="'Georgia', serif" font-size="26" font-style="italic" fill="#FFFFFF">With Sincere Appreciation</text>
  <text x="250" y="225" text-anchor="middle" font-family="sans-serif" font-size="11" letter-spacing="3" fill="#D4AF37">PARTNERSHIP EXCELLENCE</text>
</svg>
`);

writeSvg(path.join(bizDir, 'corporate-holiday.svg'), `
<svg width="500" height="350" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="350" rx="8" fill="#0E2F23" />
  <rect x="20" y="20" width="460" height="310" rx="4" stroke="#D4AF37" stroke-width="1.5" stroke-dasharray="8 6"/>
  <text x="250" y="150" text-anchor="middle" font-family="'Georgia', serif" font-size="34" font-weight="bold" fill="#FFFDF8" letter-spacing="4">SEASON'S GREETINGS</text>
  <text x="250" y="190" text-anchor="middle" font-family="'Georgia', serif" font-size="14" letter-spacing="3" fill="#D4AF37">WISHING YOU CONTINUED PROSPERITY</text>
</svg>
`);

writeSvg(path.join(bizDir, 'event-invites.svg'), `
<svg width="500" height="350" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="350" rx="8" fill="#F8F6F0" />
  <rect x="70" y="40" width="360" height="260" rx="6" fill="#FFFFFF" stroke="#E3DAC9" stroke-width="2"/>
  <text x="250" y="100" text-anchor="middle" font-family="sans-serif" font-size="11" letter-spacing="4" fill="#B55233">ANNUAL LEADERSHIP SUMMIT</text>
  <text x="250" y="150" text-anchor="middle" font-family="'Georgia', serif" font-size="28" font-weight="bold" fill="#1E232E">Innovate 2027</text>
  <text x="250" y="190" text-anchor="middle" font-family="'Georgia', serif" font-size="14" font-style="italic" fill="#5F6574">Keynotes · Executive Roundtable · Gala Dinner</text>
  <text x="250" y="240" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1E232E">NOV 18 · SAN FRANCISCO</text>
</svg>
`);

writeSvg(path.join(bizDir, 'work-anniversary.svg'), `
<svg width="500" height="350" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="500" height="350" rx="8" fill="#FDF7F2" />
  <circle cx="250" cy="130" r="45" fill="#B55233" />
  <text x="250" y="145" text-anchor="middle" font-family="'Georgia', serif" font-size="44" font-weight="bold" fill="#FFFFFF">5</text>
  <text x="250" y="220" text-anchor="middle" font-family="'Georgia', serif" font-size="24" font-weight="bold" fill="#1E232E">YEARS OF IMPACT</text>
  <text x="250" y="250" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#6B7280">Thank you for shaping our journey together.</text>
</svg>
`);

console.log('All catalogue SVGs successfully created!');
