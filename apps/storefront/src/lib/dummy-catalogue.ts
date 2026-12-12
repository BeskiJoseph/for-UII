export type CardFormat = "folded" | "flat" | "postcard";
export type Orientation = "horizontal" | "vertical";
export type PhotoCount = 0 | 1 | 2 | 3 | 4; // 4 means 4+

export interface BaseProduct {
  id: string;
  slug: string;
  title: string;
  section: "cards" | "gifts" | "business";
  price: number;
  rating?: number;
  reviewsCount?: number;
  description: string;
  image: string;
  badge?: string;
  isFavorite?: boolean;
}

export interface CardProduct extends BaseProduct {
  section: "cards";
  artist: string;
  category: string; // e.g. "holidays", "birthday", "everyday", "invitations"
  subcategory: string; // e.g. "thanksgiving", "christmas", "birthday-cards", "thank-you"
  format: CardFormat;
  orientation: Orientation;
  photos: PhotoCount;
  occasions: string[];
  styles: string[];
  colors: string[];
  isNew?: boolean;
  isBestseller?: boolean;
  paperTypes?: string[];
  dimensions?: string;
}

export interface GiftProduct extends BaseProduct {
  section: "gifts";
  subtitle: string;
  giftCategory: string; // "stationery", "keepsakes", "gift-sets", "drinkware", "living"
  occasions: string[];
  recipients: string[]; // "her", "him", "couples", "kids", "team"
  colors: string[];
  isPersonalizable: boolean;
  inStock: boolean;
  deliveryEst?: string;
  details: string[];
}

export interface BusinessProduct extends BaseProduct {
  section: "business";
  productType: string; // "greeting-cards", "business-cards", "invitations", "stationery"
  category: string;
  subcategory: string;
  occasions: string[];
  styles: string[];
  minQuantity: number;
  pricePerUnit: number;
  samplePrice: number;
  isPersonalizable: boolean;
  tiers: { qty: number; unitPrice: number }[];
  details: string[];
}

export type AnyProduct = CardProduct | GiftProduct | BusinessProduct;

// Category Metadata
export interface CategoryMeta {
  title: string;
  description: string;
  section: "cards" | "gifts" | "business";
  slug: string;
  parentCategory?: string;
}

export const CATEGORY_METADATA: Record<string, CategoryMeta> = {
  // Cards main & subcategories
  "cards": {
    title: "All Cards",
    description: "Personalised greeting cards printed on luxury heavy-weight paper and mailed directly for you.",
    section: "cards",
    slug: "cards",
  },
  "cards/holidays": {
    title: "Holiday Cards",
    description: "Spread cheer all year round with handcrafted holiday cards for every celebration.",
    section: "cards",
    slug: "holidays",
  },
  "cards/holidays/thanksgiving": {
    title: "Thanksgiving Cards",
    description: "Share warmth, gratitude, and good wishes with custom Thanksgiving greetings.",
    section: "cards",
    slug: "thanksgiving",
    parentCategory: "holidays",
  },
  "cards/holidays/christmas": {
    title: "Christmas Cards",
    description: "Festive Christmas cards featuring elegant gold accents, cozy illustrations, and photo slots.",
    section: "cards",
    slug: "christmas",
    parentCategory: "holidays",
  },
  "cards/holidays/diwali": {
    title: "Diwali Cards",
    description: "Celebrate the festival of lights with luminous, festive designs for friends and family.",
    section: "cards",
    slug: "diwali",
    parentCategory: "holidays",
  },
  "cards/holidays/new-year": {
    title: "New Year Cards",
    description: "Ring in a fresh chapter with sparkling typography and cheerful new beginnings.",
    section: "cards",
    slug: "new-year",
    parentCategory: "holidays",
  },
  "cards/holidays/valentines": {
    title: "Valentine's Day Cards",
    description: "Romantic, playful, and heartwarming messages crafted for the ones you adore.",
    section: "cards",
    slug: "valentines",
    parentCategory: "holidays",
  },
  "cards/birthday": {
    title: "Birthday Cards",
    description: "Send birthday smiles with fun, whimsical, and elegant cards for all ages.",
    section: "cards",
    slug: "birthday",
  },
  "cards/birthday/birthday-cards": {
    title: "Birthday Cards",
    description: "Unique birthday cards created by independent artists. Personalise with your message.",
    section: "cards",
    slug: "birthday-cards",
    parentCategory: "birthday",
  },
  "cards/birthday/kids-birthday": {
    title: "Kids Birthday Cards",
    description: "Colorful, playful cards filled with animals, magic, and cheerful celebrations.",
    section: "cards",
    slug: "kids-birthday",
    parentCategory: "birthday",
  },
  "cards/birthday/milestone-birthday": {
    title: "Milestone Birthday Cards",
    description: "Celebrate the big 30, 40, 50, 60 and beyond in timeless style.",
    section: "cards",
    slug: "milestone-birthday",
    parentCategory: "birthday",
  },
  "cards/everyday": {
    title: "Everyday Cards",
    description: "From heartfelt thank-yous to gentle thinking-of-you notes, stay connected every day.",
    section: "cards",
    slug: "everyday",
  },
  "cards/everyday/thank-you": {
    title: "Thank You Cards",
    description: "Express sincere gratitude with cards as thoughtful as the kindness received.",
    section: "cards",
    slug: "thank-you",
    parentCategory: "everyday",
  },
  "cards/everyday/thinking-of-you": {
    title: "Thinking of You Cards",
    description: "A small note that speaks volumes. Let someone know they are on your mind.",
    section: "cards",
    slug: "thinking-of-you",
    parentCategory: "everyday",
  },
  "cards/everyday/love-friendship": {
    title: "Love & Friendship Cards",
    description: "Celebrate enduring bonds, kindred spirits, and the people who make life brighter.",
    section: "cards",
    slug: "love-friendship",
    parentCategory: "everyday",
  },
  "cards/everyday/congratulations": {
    title: "Congratulations Cards",
    description: "Toast big milestones, new homes, promotions, and proud accomplishments.",
    section: "cards",
    slug: "congratulations",
    parentCategory: "everyday",
  },
  "cards/everyday/sympathy": {
    title: "Sympathy Cards",
    description: "Comforting, tender words and understated beauty to offer solace and remembrance.",
    section: "cards",
    slug: "sympathy",
    parentCategory: "everyday",
  },
  "cards/invitations": {
    title: "Invitations & Announcements",
    description: "Beautifully printed invitations for gatherings, baby showers, weddings, and milestones.",
    section: "cards",
    slug: "invitations",
  },
  "cards/invitations/wedding": {
    title: "Wedding Invitations & Save the Dates",
    description: "Heirloom-grade paper, foil details, and bespoke styles for your special day.",
    section: "cards",
    slug: "wedding",
    parentCategory: "invitations",
  },
  "cards/invitations/baby-shower": {
    title: "Baby Shower Invitations",
    description: "Adorable, tender invitations to welcome the newest arrival.",
    section: "cards",
    slug: "baby-shower",
    parentCategory: "invitations",
  },
  "cards/create-your-own": {
    title: "Create Your Own Card",
    description: "Upload your photos, pick your typography, and build a unique custom card from scratch.",
    section: "cards",
    slug: "create-your-own",
  },

  // Gifts
  "gifts": {
    title: "Curated Gifts",
    description: "Delightful keepsakes, artisan stationery, and personalised gift boxes delivered with love.",
    section: "gifts",
    slug: "gifts",
  },
  "gifts/birthday": {
    title: "Birthday Gifts",
    description: "Thoughtful gift sets, journals, and keepsakes made to make their day unforgettable.",
    section: "gifts",
    slug: "birthday",
  },
  "gifts/recipient/for-her": {
    title: "Gifts for Her",
    description: "Charming botanical prints, luxury embossed stationery, and fragrant home comforts.",
    section: "gifts",
    slug: "for-her",
    parentCategory: "recipient",
  },
  "gifts/recipient/for-him": {
    title: "Gifts for Him",
    description: "Refined leather desk goods, premium stationery notebooks, and classic accessories.",
    section: "gifts",
    slug: "for-him",
    parentCategory: "recipient",
  },
  "gifts/recipient/for-couples": {
    title: "Gifts for Couples",
    description: "Personalised anniversary keepsakes, matching mug sets, and home decor.",
    section: "gifts",
    slug: "for-couples",
    parentCategory: "recipient",
  },
  "gifts/recipient/for-team": {
    title: "Gifts for Coworkers & Team",
    description: "Inspiring workspace goods and appreciation boxes that elevate any desk.",
    section: "gifts",
    slug: "for-team",
    parentCategory: "recipient",
  },
  "gifts/stationery": {
    title: "Artisan Stationery Sets",
    description: "Fountain-pen friendly correspondence sets, wax seal kits, and gilded notepads.",
    section: "gifts",
    slug: "stationery",
  },
  "gifts/keepsakes": {
    title: "Personalised Keepsakes",
    description: "Custom engraved and printed keepsakes preserved in museum-grade paper and wood.",
    section: "gifts",
    slug: "keepsakes",
  },

  // Business
  "business": {
    title: "Magical Mails for Business",
    description: "Delight clients, celebrate employees, and automate corporate mailings at scale.",
    section: "business",
    slug: "business",
  },
  "business/business-cards": {
    title: "Custom Business Cards",
    description: "Heavyweight 400gsm cotton and silk business cards with crisp foil and matte finishes.",
    section: "business",
    slug: "business-cards",
  },
  "business/greeting-cards": {
    title: "Corporate Greeting Cards",
    description: "Foster genuine relationships with handwritten-style cards sent automatically on key milestones.",
    section: "business",
    slug: "greeting-cards",
  },
  "business/greeting-cards/automated-birthday": {
    title: "Automated Employee Birthday Cards",
    description: "Never miss a teammate's birthday. Automated scheduled deliveries with real signatures.",
    section: "business",
    slug: "automated-birthday",
    parentCategory: "greeting-cards",
  },
  "business/greeting-cards/thank-you": {
    title: "Client Appreciation Cards",
    description: "Show high-value partners and clients how much their collaboration means.",
    section: "business",
    slug: "thank-you",
    parentCategory: "greeting-cards",
  },
  "business/greeting-cards/holiday": {
    title: "Corporate Holiday Cards",
    description: "Elevate your year-end greetings with company logo placement and custom signatures.",
    section: "business",
    slug: "holiday",
    parentCategory: "greeting-cards",
  },
  "business/invitations": {
    title: "Corporate Event Invitations",
    description: "Polished invites for galas, product launches, summits, and executive dinners.",
    section: "business",
    slug: "invitations",
  },
};

// -------------------------------------------------------------
// DUMMY PRODUCTS CATALOGUE
// -------------------------------------------------------------

export const DUMMY_CARDS: CardProduct[] = [
  // Thanksgiving (matching reference)
  {
    id: "card-grateful-for-you",
    slug: "feeling-grateful-for-you",
    title: "Feeling Grateful For You",
    section: "cards",
    price: 4.50,
    artist: "Ellen Schlegelmilch Design",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "folded",
    orientation: "vertical",
    photos: 0,
    occasions: ["Thanksgiving", "Thank You", "Everyday"],
    styles: ["Typographic", "Warm & Cozy", "Modern"],
    colors: ["Warm Ivory", "Terracotta", "Mustard"],
    isBestseller: true,
    rating: 4.9,
    reviewsCount: 38,
    description: "Express your warmest gratitude with this soft rainbow typographic card. Printed on 300 gsm textured recycled cotton paper.",
    image: "/images/cards/grateful-for-you.svg",
    paperTypes: ["300 gsm Cotton Rag", "350 gsm Silk", "100% Recycled Matte"],
    dimensions: "5 x 7 in (Folded)",
  },
  {
    id: "card-thanksgiving-turkey",
    slug: "thanksgiving-turkey",
    title: "Thanksgiving Turkey",
    section: "cards",
    price: 4.50,
    artist: "Caitlin Keegan",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "folded",
    orientation: "horizontal",
    photos: 0,
    occasions: ["Thanksgiving"],
    styles: ["Illustrated", "Folk Art", "Vintage"],
    colors: ["Olive Green", "Terracotta", "Mustard"],
    isBestseller: true,
    rating: 5.0,
    reviewsCount: 64,
    description: "A rich folk-art inspired illustrated wild turkey surrounded by golden autumn botanicals and acorns.",
    image: "/images/cards/thanksgiving-turkey.svg",
    paperTypes: ["300 gsm Matte", "350 gsm Silk"],
    dimensions: "7 x 5 in (Folded)",
  },
  {
    id: "card-happy-thanksgiving",
    slug: "happy-thanksgiving-cheers",
    title: "Happy Thanksgiving Cheers",
    section: "cards",
    price: 4.50,
    artist: "The London Studio",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "folded",
    orientation: "vertical",
    photos: 0,
    occasions: ["Thanksgiving", "Party"],
    styles: ["Illustrated", "Playful", "Modern"],
    colors: ["Terracotta", "Blush", "Warm Ivory"],
    isNew: true,
    rating: 4.8,
    reviewsCount: 19,
    description: "Raise a toast with sparkling cider and warm pumpkin pie. Perfect for inviting friends to Friendsgiving or saying thanks.",
    image: "/images/cards/happy-thanksgiving-cheers.svg",
    paperTypes: ["300 gsm Matte"],
    dimensions: "5 x 7 in (Folded)",
  },
  {
    id: "card-anticipated-showdown",
    slug: "pie-showdown",
    title: "The Most Anticipated Showdown",
    section: "cards",
    price: 4.50,
    artist: "Paper Raven Co.",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "flat",
    orientation: "vertical",
    photos: 0,
    occasions: ["Thanksgiving"],
    styles: ["Humorous", "Illustrated"],
    colors: ["Warm Ivory", "Terracotta"],
    rating: 4.9,
    reviewsCount: 27,
    description: "Pecan pie vs. pumpkin pie: the annual battle of taste buds! A fun, cozy card sure to bring smiles to dinner guests.",
    image: "/images/cards/pie-showdown.svg",
    dimensions: "5 x 7 in (Flat)",
  },
  {
    id: "card-wonderful-time-year",
    slug: "wonderful-time-of-the-year",
    title: "Most Wonderful Time Of The Year",
    section: "cards",
    price: 4.50,
    artist: "Fox & Velvet",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "folded",
    orientation: "vertical",
    photos: 0,
    occasions: ["Thanksgiving", "Autumn"],
    styles: ["Botanical", "Warm & Cozy"],
    colors: ["Sage Green", "Terracotta", "Mustard"],
    rating: 4.7,
    reviewsCount: 14,
    description: "Whimsical acorns, pies, and autumn leaves celebrating the coziest season of all.",
    image: "/images/cards/wonderful-time.svg",
    dimensions: "5 x 7 in (Folded)",
  },
  {
    id: "card-give-thanks",
    slug: "give-thanks-pilgrim",
    title: "Give Thanks Together",
    section: "cards",
    price: 4.50,
    artist: "Margo Paper Co.",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "postcard",
    orientation: "vertical",
    photos: 0,
    occasions: ["Thanksgiving"],
    styles: ["Folk Art", "Handlettered"],
    colors: ["Blush", "Terracotta", "Sage Green"],
    rating: 4.8,
    reviewsCount: 31,
    description: "A gentle hand-painted watercolor turkey with warm script 'Give Thanks'.",
    image: "/images/cards/give-thanks.svg",
    dimensions: "4 x 6 in (Postcard)",
  },
  {
    id: "card-thankful-wreath",
    slug: "thankful-for-you-wreath",
    title: "Thankful For You Autumn Wreath",
    section: "cards",
    price: 4.50,
    artist: "Belle Lettering",
    category: "holidays",
    subcategory: "thanksgiving",
    format: "flat",
    orientation: "vertical",
    photos: 1,
    occasions: ["Thanksgiving", "Thank You"],
    styles: ["Floral", "Elegant", "Photo Card"],
    colors: ["Navy", "Mustard", "Terracotta"],
    isBestseller: true,
    rating: 5.0,
    reviewsCount: 88,
    description: "An elegant dark charcoal background framed with blooming autumn florals and golden script.",
    image: "/images/cards/thankful-wreath.svg",
    dimensions: "5 x 7 in (Flat)",
  },
  // Birthday Cards
  {
    id: "card-birthday-botanical",
    slug: "botanical-birthday-celebration",
    title: "Wildflower Birthday Wish",
    section: "cards",
    price: 4.50,
    artist: "Studio Nocturne",
    category: "birthday",
    subcategory: "birthday-cards",
    format: "folded",
    orientation: "vertical",
    photos: 0,
    occasions: ["Birthday"],
    styles: ["Botanical", "Foil Pressed", "Elegant"],
    colors: ["Sage Green", "Blush", "Warm Ivory"],
    isBestseller: true,
    rating: 4.9,
    reviewsCount: 52,
    description: "Pressed prairie wildflowers with shimmering gold foil accents wishing them their happiest year yet.",
    image: "/images/cards/birthday-botanical.svg",
    dimensions: "5 x 7 in (Folded)",
  },
  {
    id: "card-birthday-balloon-animals",
    slug: "balloon-animal-parade",
    title: "Balloon Animal Parade",
    section: "cards",
    price: 4.50,
    artist: "Little Fox Art",
    category: "birthday",
    subcategory: "kids-birthday",
    format: "folded",
    orientation: "horizontal",
    photos: 1,
    occasions: ["Birthday", "Kids Birthday"],
    styles: ["Playful", "Illustrated", "Photo Card"],
    colors: ["Blush", "Mustard", "Sage Green"],
    rating: 5.0,
    reviewsCount: 41,
    description: "A joyful parade of pastel balloon animals holding party hats and confetti. Add the birthday kid's photo inside!",
    image: "/images/cards/birthday-balloon.svg",
    dimensions: "7 x 5 in (Folded)",
  },
  {
    id: "card-birthday-milestone-gold",
    slug: "golden-milestone-cheers",
    title: "Golden Milestone Cheers",
    section: "cards",
    price: 4.50,
    artist: "Wildwood Press",
    category: "birthday",
    subcategory: "milestone-birthday",
    format: "flat",
    orientation: "vertical",
    photos: 2,
    occasions: ["Birthday", "Milestone Birthday"],
    styles: ["Modern", "Minimalist", "Foil Pressed"],
    colors: ["Navy", "Warm Ivory"],
    rating: 4.9,
    reviewsCount: 33,
    description: "Sophisticated deep navy and champagne gold card honoring significant milestones: 30, 40, 50, 60 or custom.",
    image: "/images/cards/birthday-milestone.svg",
    dimensions: "5 x 7 in (Flat)",
  },
  // Everyday & Thank You
  {
    id: "card-linen-thank-you",
    slug: "linen-calligraphy-thank-you",
    title: "Linen Calligraphy Thank You",
    section: "cards",
    price: 4.00,
    artist: "Ellen Schlegelmilch Design",
    category: "everyday",
    subcategory: "thank-you",
    format: "folded",
    orientation: "horizontal",
    photos: 0,
    occasions: ["Thank You", "Everyday"],
    styles: ["Minimalist", "Calligraphy", "Elegant"],
    colors: ["Warm Ivory", "Terracotta"],
    isBestseller: true,
    rating: 5.0,
    reviewsCount: 110,
    description: "Timeless letterpress typography on double-thick cotton cardstock. Clean, genuine, and always appropriate.",
    image: "/images/cards/thank-you-linen.svg",
    dimensions: "7 x 5 in (Folded)",
  },
  {
    id: "card-thinking-sunburst",
    slug: "warm-sunburst-thinking-of-you",
    title: "Warm Sunburst Thinking of You",
    section: "cards",
    price: 4.25,
    artist: "Caitlin Keegan",
    category: "everyday",
    subcategory: "thinking-of-you",
    format: "flat",
    orientation: "vertical",
    photos: 0,
    occasions: ["Thinking of You", "Everyday"],
    styles: ["Modern", "Illustrated"],
    colors: ["Mustard", "Terracotta", "Warm Ivory"],
    rating: 4.8,
    reviewsCount: 46,
    description: "Radiant hand-carved sun print with gentle words sending warmth, quiet comfort, and loving thoughts.",
    image: "/images/cards/thinking-sunburst.svg",
    dimensions: "5 x 7 in (Flat)",
  },
  {
    id: "card-soft-eucalyptus-sympathy",
    slug: "soft-eucalyptus-sympathy",
    title: "Gentle Eucalyptus Sympathy",
    section: "cards",
    price: 4.50,
    artist: "Studio Nocturne",
    category: "everyday",
    subcategory: "sympathy",
    format: "folded",
    orientation: "vertical",
    photos: 0,
    occasions: ["Sympathy"],
    styles: ["Botanical", "Watercolor", "Minimalist"],
    colors: ["Sage Green", "Warm Ivory"],
    rating: 4.9,
    reviewsCount: 28,
    description: "A tender watercolor branch of silver dollar eucalyptus with heartfelt words of condolence.",
    image: "/images/cards/sympathy-eucalyptus.svg",
    dimensions: "5 x 7 in (Folded)",
  },
  // Invitations
  {
    id: "card-botanical-arch-wedding",
    slug: "botanical-arch-wedding-suite",
    title: "Botanical Arch Wedding Suite",
    section: "cards",
    price: 4.75,
    artist: "Belle Lettering",
    category: "invitations",
    subcategory: "wedding",
    format: "flat",
    orientation: "vertical",
    photos: 1,
    occasions: ["Wedding", "Save the Dates"],
    styles: ["Elegant", "Floral", "Modern"],
    colors: ["Sage Green", "Warm Ivory", "Terracotta"],
    isBestseller: true,
    rating: 5.0,
    reviewsCount: 79,
    description: "An architectural arch lined with delicate olive boughs and modern serif script. Features a back panel for event details.",
    image: "/images/cards/wedding-arch.svg",
    dimensions: "5 x 7 in (Flat)",
  },
  {
    id: "card-woodland-baby-shower",
    slug: "sweet-woodland-baby-shower",
    title: "Sweet Woodland Baby Shower",
    section: "cards",
    price: 4.50,
    artist: "Little Fox Art",
    category: "invitations",
    subcategory: "baby-shower",
    format: "flat",
    orientation: "vertical",
    photos: 0,
    occasions: ["Baby Shower"],
    styles: ["Illustrated", "Whimsical"],
    colors: ["Sage Green", "Blush", "Warm Ivory"],
    rating: 4.9,
    reviewsCount: 37,
    description: "A gentle watercolor baby deer and forest greenery welcoming mom-to-be and her bundle of joy.",
    image: "/images/cards/baby-shower-woodland.svg",
    dimensions: "5 x 7 in (Flat)",
  },
  // Christmas & Holidays
  {
    id: "card-evergreen-christmas",
    slug: "mist-evergreen-christmas",
    title: "Misty Evergreen Pines",
    section: "cards",
    price: 4.50,
    artist: "Wildwood Press",
    category: "holidays",
    subcategory: "christmas",
    format: "folded",
    orientation: "horizontal",
    photos: 3,
    occasions: ["Christmas", "Holiday"],
    styles: ["Modern", "Botanical", "Photo Card"],
    colors: ["Sage Green", "Warm Ivory"],
    isBestseller: true,
    rating: 4.9,
    reviewsCount: 84,
    description: "Deep alpine pine forest with room for 3 family photos and year-in-review message inside.",
    image: "/images/cards/christmas-pines.svg",
    dimensions: "7 x 5 in (Folded)",
  },
  {
    id: "card-diwali-diya",
    slug: "golden-diya-diwali",
    title: "Luminous Golden Diya",
    section: "cards",
    price: 4.50,
    artist: "Margo Paper Co.",
    category: "holidays",
    subcategory: "diwali",
    format: "folded",
    orientation: "vertical",
    photos: 0,
    occasions: ["Diwali", "Holiday"],
    styles: ["Foil Pressed", "Festive", "Illustrated"],
    colors: ["Plum", "Mustard", "Terracotta"],
    isNew: true,
    rating: 5.0,
    reviewsCount: 22,
    description: "A shimmering clay diya surrounded by intricate marigold garlands and warm Diwali blessings.",
    image: "/images/cards/diwali-diya.svg",
    dimensions: "5 x 7 in (Folded)",
  },
];

export const DUMMY_GIFTS: GiftProduct[] = [
  {
    id: "gift-artisan-stationery-box",
    slug: "artisan-embossed-stationery-set",
    title: "Artisan Embossed Stationery Set",
    subtitle: "24 Personalized Correspondence Cards with Wax Seal",
    section: "gifts",
    price: 38.00,
    giftCategory: "stationery",
    occasions: ["Birthday", "Thank You", "Everyday"],
    recipients: ["her", "him", "team"],
    colors: ["Warm Ivory", "Terracotta", "Sage Green"],
    isPersonalizable: true,
    inStock: true,
    rating: 4.9,
    reviewsCount: 47,
    deliveryEst: "Ships in 2-3 days",
    description: "Our signature heirloom letterpress stationery box. Includes 24 heavy-weight cards custom debossed with the recipient's initials, lined envelopes, and an organic brass seal stamp.",
    image: "/images/gifts/stationery-box.svg",
    details: [
      "Custom hot-foil or blind debossed monogram",
      "350gsm 100% Cotton Mohawk Superfine paper",
      "24 Tissue-lined Euro-flap envelopes",
      "Rigid kraft gift box with terracotta grosgrain ribbon",
    ],
  },
  {
    id: "gift-botanical-ceramic-mug",
    slug: "hand-thrown-terracotta-ceramic-mug",
    title: "Hand-Thrown Terracotta Ceramic Mug",
    subtitle: "Locally crafted 12oz stoneware with raw clay base",
    section: "gifts",
    price: 28.00,
    giftCategory: "living",
    occasions: ["Birthday", "Housewarming", "Thank You"],
    recipients: ["her", "him", "couples"],
    colors: ["Terracotta", "Warm Ivory"],
    isPersonalizable: true,
    inStock: true,
    rating: 5.0,
    reviewsCount: 63,
    description: "Each mug is individually wheel-thrown and dipped in a creamy speckled glaze, highlighting the natural warm terracotta clay beneath.",
    image: "/images/gifts/ceramic-mug.svg",
    details: [
      "12 fl oz capacity, comfortable three-finger handle",
      "Dishwasher and microwave safe lead-free glaze",
      "Optional laser-etched custom name on base",
    ],
  },
  {
    id: "gift-curated-comfort-box",
    slug: "hygge-morning-care-package",
    title: "The Hygge Morning Gift Box",
    subtitle: "Artisan coffee, lavender oat candle & brass spoon",
    section: "gifts",
    price: 54.00,
    giftCategory: "gift-sets",
    occasions: ["Birthday", "Thinking of You", "Thank You"],
    recipients: ["her", "couples", "team"],
    colors: ["Warm Ivory", "Sage Green"],
    isPersonalizable: true,
    inStock: true,
    rating: 4.8,
    reviewsCount: 39,
    description: "A cozy morning ritual in a keepsake gift box. Features single-origin freshly roasted beans, a hand-poured soy candle, and a personalised greeting card.",
    image: "/images/gifts/comfort-box.svg",
    details: [
      "12oz Single Origin Whole Bean Coffee",
      "8oz Hand-poured soy wax lavender candle (45hr burn)",
      "Solid brass measuring spoon",
      "Personalised greeting card included inside",
    ],
  },
  {
    id: "gift-custom-leather-journal",
    slug: "monogrammed-vegetable-tanned-journal",
    title: "Monogrammed Italian Leather Journal",
    subtitle: "Refillable notebook with Smyth-sewn archival paper",
    section: "gifts",
    price: 46.00,
    giftCategory: "stationery",
    occasions: ["Birthday", "Anniversary", "Milestone"],
    recipients: ["him", "her", "team"],
    colors: ["Terracotta", "Navy"],
    isPersonalizable: true,
    inStock: true,
    rating: 4.9,
    reviewsCount: 71,
    description: "Handcrafted from full-grain Tuscan vegetable-tanned leather that develops a rich, personal patina over years of use.",
    image: "/images/gifts/leather-journal.svg",
    details: [
      "Free 3-letter gold foil monogramming",
      "192 pages 100gsm fountain-pen friendly cream paper",
      "Lays completely flat when open",
      "Elastic band closure and ribbon bookmark",
    ],
  },
  {
    id: "gift-brass-desk-pen",
    slug: "solid-brass-rollerball-pen",
    title: "Solid Brass Precision Rollerball Pen",
    subtitle: "Heavyweight heirloom writing instrument",
    section: "gifts",
    price: 34.00,
    giftCategory: "stationery",
    occasions: ["Birthday", "Thank You", "Milestone"],
    recipients: ["him", "team"],
    colors: ["Mustard", "Warm Ivory"],
    isPersonalizable: true,
    inStock: true,
    rating: 4.9,
    reviewsCount: 29,
    description: "Machined from a single solid bar of untreated brass that ages gracefully. Balanced weight gives a luxurious, effortless stroke.",
    image: "/images/gifts/brass-pen.svg",
    details: [
      "Uses standard Schmidt or Pilot G2 refills",
      "Laser-engraved initials included",
      "Packaged in custom felt travel sheath",
    ],
  },
  {
    id: "gift-botanical-keepsake-frame",
    slug: "floating-glass-botanical-frame",
    title: "Pressed Flower Floating Glass Frame",
    subtitle: "Hand-soldered brass frame with real preserved flora",
    section: "gifts",
    price: 42.00,
    giftCategory: "keepsakes",
    occasions: ["Anniversary", "Birthday", "Housewarming"],
    recipients: ["her", "couples"],
    colors: ["Warm Ivory", "Sage Green"],
    isPersonalizable: false,
    inStock: true,
    rating: 5.0,
    reviewsCount: 34,
    description: "Double pane floating glass frame showcasing preserved larkspur and fern botanicals with vintage chain hanging hardware.",
    image: "/images/gifts/botanical-frame.svg",
    details: [
      "8 x 10 in handcrafted vintage brass frame",
      "100% naturally dried botanical specimens",
      "Ready to hang with brass antique chain",
    ],
  },
  {
    id: "gift-kids-wooden-memory-game",
    slug: "heirloom-wooden-memory-matching-game",
    title: "Heirloom Forest Animals Matching Game",
    subtitle: "24 Solid Beechwood tiles with cotton drawstring bag",
    section: "gifts",
    price: 32.00,
    giftCategory: "keepsakes",
    occasions: ["Birthday", "Kids Birthday"],
    recipients: ["kids"],
    colors: ["Sage Green", "Warm Ivory"],
    isPersonalizable: true,
    inStock: true,
    rating: 4.9,
    reviewsCount: 18,
    description: "Smooth solid beechwood tiles printed with charming woodland creature illustrations. Non-toxic organic water-based inks.",
    image: "/images/gifts/wooden-game.svg",
    details: [
      "Personalised engraved linen storage pouch",
      "Eco-certified sustainable European beechwood",
      "Tested safe for children ages 3+",
    ],
  },
  {
    id: "gift-honeycomb-beeswax-candle-pair",
    slug: "pure-beeswax-taper-candle-pair",
    title: "Hand-Rolled Honeycomb Beeswax Tapers",
    subtitle: "Set of two 10in pure beeswax tapers with natural honey scent",
    section: "gifts",
    price: 22.00,
    giftCategory: "living",
    occasions: ["Housewarming", "Thank You", "Everyday"],
    recipients: ["her", "couples", "team"],
    colors: ["Mustard", "Warm Ivory"],
    isPersonalizable: false,
    inStock: true,
    rating: 4.8,
    reviewsCount: 22,
    description: "Hand-rolled from 100% pure Canadian beeswax. Naturally cleanses the air and burns with a gentle, calming golden flame.",
    image: "/images/gifts/beeswax-candles.svg",
    details: [
      "100% pure unbleached beeswax",
      "Natural honey and wildflower aroma",
      "Burn time approx 8 hours per taper",
    ],
  },
];

export const DUMMY_BUSINESS: BusinessProduct[] = [
  {
    id: "biz-cotton-business-cards",
    slug: "custom-cotton-business-cards",
    title: "Signature Cotton Business Cards",
    productType: "business-cards",
    section: "business",
    price: 45.00,
    category: "business-cards",
    subcategory: "custom-business-cards",
    occasions: ["Networking", "Brand Launch", "Client Meeting"],
    styles: ["Minimalist", "Letterpress", "Foil Pressed"],
    minQuantity: 50,
    pricePerUnit: 0.90,
    samplePrice: 5.00,
    isPersonalizable: true,
    rating: 4.9,
    reviewsCount: 82,
    description: "Substantial 400gsm cotton business cards with tactile depth, available with blind debossing, foil stamping, or crisp full-color printing.",
    image: "/images/business/cotton-cards.svg",
    tiers: [
      { qty: 50, unitPrice: 0.90 },
      { qty: 100, unitPrice: 0.75 },
      { qty: 250, unitPrice: 0.55 },
      { qty: 500, unitPrice: 0.42 },
      { qty: 1000, unitPrice: 0.32 },
    ],
    details: [
      "3.5 x 2.0 in standard US business card size",
      "400 gsm French Paper Co. Cotton Rag",
      "Foil stamping in Gold, Copper, or Matte Black",
      "Free digital proof in 2 hours",
    ],
  },
  {
    id: "biz-automated-birthday-system",
    slug: "automated-employee-birthday-service",
    title: "Automated Employee Birthday Cards",
    productType: "greeting-cards",
    section: "business",
    price: 3.80,
    category: "greeting-cards",
    subcategory: "automated-birthday",
    occasions: ["Employee Milestones", "Birthday"],
    styles: ["Modern Minimalist", "Handwritten Font"],
    minQuantity: 10,
    pricePerUnit: 3.80,
    samplePrice: 0.00,
    isPersonalizable: true,
    rating: 5.0,
    reviewsCount: 54,
    description: "Sync your HRIS or CSV. Real pens write your message and CEO signature, and each card mails automatically 5 days before each employee's birthday.",
    image: "/images/business/automated-birthday.svg",
    tiers: [
      { qty: 10, unitPrice: 4.20 },
      { qty: 50, unitPrice: 3.80 },
      { qty: 100, unitPrice: 3.40 },
      { qty: 500, unitPrice: 2.95 },
    ],
    details: [
      "Sync with Gusto, BambooHR, Rippling or upload CSV",
      "Realistic robotic ballpoint pen handwriting",
      "Includes first-class postage and direct mailbox delivery",
      "Upload team signatures & custom brand logo",
    ],
  },
  {
    id: "biz-client-appreciation-notecard",
    slug: "executive-client-thank-you-cards",
    title: "Executive Client Thank You Cards",
    productType: "greeting-cards",
    section: "business",
    price: 3.20,
    category: "greeting-cards",
    subcategory: "thank-you",
    occasions: ["Client Appreciation", "Contract Closing"],
    styles: ["Classic Corporate", "Elegant Foil"],
    minQuantity: 25,
    pricePerUnit: 3.20,
    samplePrice: 5.00,
    isPersonalizable: true,
    rating: 4.9,
    reviewsCount: 39,
    description: "Deep charcoal cardstock with metallic champagne foil logo stamping. The ultimate high-touch touchpoint after closing major client partnerships.",
    image: "/images/business/client-thank-you.svg",
    tiers: [
      { qty: 25, unitPrice: 3.60 },
      { qty: 50, unitPrice: 3.20 },
      { qty: 100, unitPrice: 2.80 },
      { qty: 250, unitPrice: 2.30 },
    ],
    details: [
      "Heavyweight 350gsm Silk cardstock",
      "Foil stamped company crest or logo on front",
      "Blank or custom pre-printed message inside",
      "Includes peel-and-seal matching envelopes",
    ],
  },
  {
    id: "biz-corporate-holiday-suite",
    slug: "premium-corporate-holiday-cards",
    title: "Corporate Holiday Greetings Suite",
    productType: "greeting-cards",
    section: "business",
    price: 3.40,
    category: "greeting-cards",
    subcategory: "holiday",
    occasions: ["Holidays", "New Year"],
    styles: ["Festive", "Elegant Foil", "Modern Minimalist"],
    minQuantity: 50,
    pricePerUnit: 3.40,
    samplePrice: 5.00,
    isPersonalizable: true,
    rating: 4.8,
    reviewsCount: 67,
    description: "Leave a lasting impression with festive cards sent to clients and stakeholders. Fully managed address list upload and bulk mailing service.",
    image: "/images/business/corporate-holiday.svg",
    tiers: [
      { qty: 50, unitPrice: 3.40 },
      { qty: 100, unitPrice: 3.00 },
      { qty: 250, unitPrice: 2.50 },
      { qty: 500, unitPrice: 2.10 },
      { qty: 1000, unitPrice: 1.85 },
    ],
    details: [
      "Custom company logo & signature line insertion",
      "Foil stamping in Gold or Silver",
      "Full turnkey mailing service: We stamp and mail for you",
    ],
  },
  {
    id: "biz-gala-event-invitations",
    slug: "executive-summit-gala-invitations",
    title: "Executive Summit & Gala Invitations",
    productType: "invitations",
    section: "business",
    price: 4.10,
    category: "invitations",
    subcategory: "business-invites",
    occasions: ["Corporate Events", "Fundraiser Gala", "Annual Summit"],
    styles: ["Modern Minimalist", "Foil Pressed"],
    minQuantity: 25,
    pricePerUnit: 4.10,
    samplePrice: 5.00,
    isPersonalizable: true,
    rating: 5.0,
    reviewsCount: 26,
    description: "Premium invitations engineered for C-suite executive retreats, annual shareholder summits, and charity galas.",
    image: "/images/business/event-invites.svg",
    tiers: [
      { qty: 25, unitPrice: 4.50 },
      { qty: 50, unitPrice: 4.10 },
      { qty: 100, unitPrice: 3.60 },
      { qty: 250, unitPrice: 2.95 },
    ],
    details: [
      "5 x 7 in flat card on duplexed 600gsm cardstock",
      "Painted beveled edges in terracotta or metallic copper",
      "Includes matching RSVP card and envelope",
    ],
  },
  {
    id: "biz-work-anniversary-card",
    slug: "tenure-anniversary-milestone-card",
    title: "Work Anniversary Milestone Card",
    productType: "greeting-cards",
    section: "business",
    price: 3.50,
    category: "greeting-cards",
    subcategory: "anniversary",
    occasions: ["Work Anniversary", "Employee Milestones"],
    styles: ["Modern Minimalist", "Bold & Vibrant"],
    minQuantity: 10,
    pricePerUnit: 3.50,
    samplePrice: 0.00,
    isPersonalizable: true,
    rating: 4.9,
    reviewsCount: 31,
    description: "Celebrate 1, 3, 5, or 10-year team milestones with vibrant, heartfelt cards recognizing dedication and impact.",
    image: "/images/business/work-anniversary.svg",
    tiers: [
      { qty: 10, unitPrice: 3.90 },
      { qty: 50, unitPrice: 3.50 },
      { qty: 100, unitPrice: 3.10 },
      { qty: 250, unitPrice: 2.60 },
    ],
    details: [
      "Custom number milestone foil embossing",
      "Space for peer signatures and team memories",
      "Optional gift card attachment inside",
    ],
  },
];

// -------------------------------------------------------------
// FILTER & SEARCH QUERY HELPERS
// -------------------------------------------------------------

export interface ProductFilterState {
  // Cards filters
  format?: CardFormat[];
  orientation?: Orientation[];
  photos?: PhotoCount[];
  occasion?: string[];
  style?: string[];
  color?: string[];
  artist?: string[];

  // Gifts filters
  giftCategory?: string[];
  recipient?: string[];
  priceRange?: ("under-25" | "25-50" | "50-100" | "over-100")[];
  personalization?: ("yes" | "no")[];
  inStockOnly?: boolean;

  // Business filters
  productType?: string[];
  designStyle?: string[];
  quantity?: number;

  // Common
  search?: string;
  sortBy?: "featured" | "bestseller" | "price-asc" | "price-desc" | "newest" | "rating";
}

export function getAllProducts(): AnyProduct[] {
  return [...DUMMY_CARDS, ...DUMMY_GIFTS, ...DUMMY_BUSINESS];
}

export function getProductBySlug(slug: string): AnyProduct | undefined {
  return getAllProducts().find((p) => p.slug === slug || p.id === slug);
}

export function getProductsBySection(section: "cards" | "gifts" | "business"): AnyProduct[] {
  if (section === "cards") return DUMMY_CARDS;
  if (section === "gifts") return DUMMY_GIFTS;
  return DUMMY_BUSINESS;
}

export function filterCards(
  cards: CardProduct[],
  categorySlug?: string,
  subcategorySlug?: string,
  filters?: ProductFilterState
): CardProduct[] {
  return cards.filter((card) => {
    // Category check
    if (categorySlug && categorySlug !== "all" && categorySlug !== "cards") {
      if (card.category !== categorySlug && card.subcategory !== categorySlug) {
        return false;
      }
    }
    // Subcategory check
    if (subcategorySlug && subcategorySlug !== "all") {
      if (card.subcategory !== subcategorySlug) {
        return false;
      }
    }

    if (!filters) return true;

    // Format
    if (filters.format && filters.format.length > 0) {
      if (!filters.format.includes(card.format)) return false;
    }

    // Orientation
    if (filters.orientation && filters.orientation.length > 0) {
      if (!filters.orientation.includes(card.orientation)) return false;
    }

    // Photos
    if (filters.photos && filters.photos.length > 0) {
      if (!filters.photos.includes(card.photos)) return false;
    }

    // Occasion
    if (filters.occasion && filters.occasion.length > 0) {
      const match = card.occasions.some((o) =>
        filters.occasion!.some((fo) => fo.toLowerCase() === o.toLowerCase())
      );
      if (!match) return false;
    }

    // Style
    if (filters.style && filters.style.length > 0) {
      const match = card.styles.some((s) =>
        filters.style!.some((fs) => fs.toLowerCase() === s.toLowerCase())
      );
      if (!match) return false;
    }

    // Color
    if (filters.color && filters.color.length > 0) {
      const match = card.colors.some((c) =>
        filters.color!.some((fc) => fc.toLowerCase() === c.toLowerCase())
      );
      if (!match) return false;
    }

    // Artist
    if (filters.artist && filters.artist.length > 0) {
      const match = filters.artist.some((a) =>
        card.artist.toLowerCase().includes(a.toLowerCase())
      );
      if (!match) return false;
    }

    // Search
    if (filters.search && filters.search.trim()) {
      const q = filters.search.toLowerCase().trim();
      const inTitle = card.title.toLowerCase().includes(q);
      const inArtist = card.artist.toLowerCase().includes(q);
      const inDesc = card.description.toLowerCase().includes(q);
      const inOccasion = card.occasions.some((o) => o.toLowerCase().includes(q));
      if (!inTitle && !inArtist && !inDesc && !inOccasion) return false;
    }

    return true;
  });
}

export function filterGifts(
  gifts: GiftProduct[],
  categorySlug?: string,
  subcategorySlug?: string,
  filters?: ProductFilterState
): GiftProduct[] {
  return gifts.filter((gift) => {
    if (categorySlug && categorySlug !== "all" && categorySlug !== "gifts") {
      if (categorySlug === "recipient" && subcategorySlug) {
        if (!gift.recipients.includes(subcategorySlug.replace("for-", ""))) return false;
      } else if (gift.giftCategory !== categorySlug && !gift.occasions.some(o => o.toLowerCase() === categorySlug.toLowerCase())) {
        return false;
      }
    }

    if (subcategorySlug && subcategorySlug !== "all") {
      const rec = subcategorySlug.replace("for-", "");
      const matchRec = gift.recipients.includes(rec);
      const matchCat = gift.giftCategory === subcategorySlug;
      const matchOcc = gift.occasions.some(o => o.toLowerCase() === subcategorySlug.toLowerCase());
      if (!matchRec && !matchCat && !matchOcc) return false;
    }

    if (!filters) return true;

    if (filters.giftCategory && filters.giftCategory.length > 0) {
      if (!filters.giftCategory.includes(gift.giftCategory)) return false;
    }

    if (filters.recipient && filters.recipient.length > 0) {
      const match = gift.recipients.some((r) => filters.recipient!.includes(r));
      if (!match) return false;
    }

    if (filters.occasion && filters.occasion.length > 0) {
      const match = gift.occasions.some((o) =>
        filters.occasion!.some((fo) => fo.toLowerCase() === o.toLowerCase())
      );
      if (!match) return false;
    }

    if (filters.personalization && filters.personalization.length > 0) {
      if (filters.personalization.includes("yes") && !gift.isPersonalizable) return false;
      if (filters.personalization.includes("no") && gift.isPersonalizable) return false;
    }

    if (filters.inStockOnly && !gift.inStock) return false;

    if (filters.priceRange && filters.priceRange.length > 0) {
      const match = filters.priceRange.some((range) => {
        if (range === "under-25") return gift.price < 25;
        if (range === "25-50") return gift.price >= 25 && gift.price <= 50;
        if (range === "50-100") return gift.price > 50 && gift.price <= 100;
        if (range === "over-100") return gift.price > 100;
        return true;
      });
      if (!match) return false;
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.toLowerCase().trim();
      const inTitle = gift.title.toLowerCase().includes(q);
      const inSub = gift.subtitle.toLowerCase().includes(q);
      const inDesc = gift.description.toLowerCase().includes(q);
      if (!inTitle && !inSub && !inDesc) return false;
    }

    return true;
  });
}

export function filterBusiness(
  business: BusinessProduct[],
  categorySlug?: string,
  subcategorySlug?: string,
  filters?: ProductFilterState
): BusinessProduct[] {
  return business.filter((biz) => {
    if (categorySlug && categorySlug !== "all" && categorySlug !== "business") {
      if (biz.category !== categorySlug && biz.productType !== categorySlug) {
        return false;
      }
    }
    if (subcategorySlug && subcategorySlug !== "all") {
      if (biz.subcategory !== subcategorySlug && biz.productType !== subcategorySlug) {
        return false;
      }
    }

    if (!filters) return true;

    if (filters.productType && filters.productType.length > 0) {
      if (!filters.productType.includes(biz.productType)) return false;
    }

    if (filters.occasion && filters.occasion.length > 0) {
      const match = biz.occasions.some((o) =>
        filters.occasion!.some((fo) => fo.toLowerCase() === o.toLowerCase())
      );
      if (!match) return false;
    }

    if (filters.designStyle && filters.designStyle.length > 0) {
      const match = biz.styles.some((s) =>
        filters.designStyle!.some((fs) => fs.toLowerCase() === s.toLowerCase())
      );
      if (!match) return false;
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.toLowerCase().trim();
      const inTitle = biz.title.toLowerCase().includes(q);
      const inDesc = biz.description.toLowerCase().includes(q);
      if (!inTitle && !inDesc) return false;
    }

    return true;
  });
}

export function sortProducts<T extends BaseProduct>(
  products: T[],
  sortBy?: ProductFilterState["sortBy"]
): T[] {
  const list = [...products];
  switch (sortBy) {
    case "bestseller":
      return list.sort((a, b) => ((b as any).isBestseller ? 1 : 0) - ((a as any).isBestseller ? 1 : 0));
    case "price-asc":
      return list.sort((a, b) => a.price - b.price);
    case "price-desc":
      return list.sort((a, b) => b.price - a.price);
    case "rating":
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    case "newest":
      return list.sort((a, b) => ((b as any).isNew ? 1 : 0) - ((a as any).isNew ? 1 : 0));
    case "featured":
    default:
      return list;
  }
}
