export type MenuItem = {
  label: string;
  href: string;
  icon?: string;
};

export type MenuSection = {
  title: string;
  href?: string;
  items: MenuItem[];
};

export type MegaMenuData = {
  sidebar: {
    tools: { title: string; items: MenuItem[] };
    featured: { title: string; items: MenuItem[] };
  };
  columns: MenuSection[][];
};

export const CARDS_MEGA_MENU: MegaMenuData = {
  sidebar: {
    tools: {
      title: "Tools",
      items: [
        { label: "Design Your Own", href: "/cards?view=sizes", icon: "pen" },
        { label: "Upload an Image", href: "/cards?mode=upload", icon: "image" },
        { label: "Blank Card Builder", href: "/cards?view=sizes", icon: "layers" },
      ],
    },
    featured: {
      title: "Featured",
      items: [
        { label: "Your Favorites", href: "/cards?filter=favorites", icon: "star" },
        { label: "Bestsellers", href: "/cards?sort=bestseller", icon: "gift" },
        { label: "New Arrivals", href: "/cards?sort=newest", icon: "sparkle" },
        { label: "Our Artists", href: "/how-it-works#artists", icon: "users" },
      ],
    },
  },
  columns: [
    // Column 1
    [
      {
        title: "Create Your Own",
        items: [
          { label: "Upload an Image", href: "/cards?mode=upload" },
          { label: "Build a Card", href: "/cards?view=sizes" },
          { label: "Start from a Template", href: "/cards" },
        ],
      },
      {
        title: "Holidays",
        items: [
          { label: "Thanksgiving", href: "/cards/holidays/thanksgiving" },
          { label: "Christmas Cards", href: "/cards/holidays/christmas" },
          { label: "Diwali", href: "/cards/holidays/diwali" },
          { label: "New Year", href: "/cards/holidays/new-year" },
          { label: "Valentine's Day", href: "/cards/holidays/valentines" },
          { label: "Holiday Cards", href: "/cards/holidays" },
        ],
      },
    ],
    // Column 2
    [
      {
        title: "Birthday",
        items: [
          { label: "Birthday Cards", href: "/cards/birthday/birthday-cards" },
          { label: "Kids Birthday", href: "/cards/birthday/kids-birthday" },
          { label: "Milestone Birthdays", href: "/cards/birthday/milestone-birthday" },
          { label: "Birthday Card Builder", href: "/cards?theme=birthday" },
        ],
      },
      {
        title: "Invitations",
        items: [
          { label: "Wedding Invitations", href: "/cards/invitations/wedding" },
          { label: "Baby Shower", href: "/cards/invitations/baby-shower" },
          { label: "Birthday Party", href: "/cards/invitations" },
          { label: "Save the Dates", href: "/cards/invitations/wedding" },
        ],
      },
    ],
    // Column 3
    [
      {
        title: "Everyday",
        items: [
          { label: "Thank You", href: "/cards/everyday/thank-you" },
          { label: "Thinking of You", href: "/cards/everyday/thinking-of-you" },
          { label: "Love & Friendship", href: "/cards/everyday/love-friendship" },
          { label: "Congratulations", href: "/cards/everyday/congratulations" },
          { label: "Sympathy", href: "/cards/everyday/sympathy" },
          { label: "All Everyday", href: "/cards/everyday" },
        ],
      },
    ],
    // Column 4
    [
      {
        title: "Business",
        items: [
          { label: "Automated Birthday", href: "/business/greeting-cards/automated-birthday" },
          { label: "Client Appreciation", href: "/business/greeting-cards/thank-you" },
          { label: "Corporate Holiday", href: "/business/greeting-cards/holiday" },
          { label: "Custom Business Cards", href: "/business/business-cards" },
          { label: "All Business Solutions", href: "/business" },
        ],
      },
    ],
  ],
};

export const GIFTS_MEGA_MENU: MegaMenuData = {
  sidebar: {
    tools: {
      title: "Tools",
      items: [
        { label: "Personalise a Gift", href: "/gifts", icon: "gift" },
        { label: "Care Box Builder", href: "/gifts/gift-sets", icon: "layers" },
      ],
    },
    featured: {
      title: "Featured",
      items: [
        { label: "Top Gifts", href: "/gifts?sort=bestseller", icon: "star" },
        { label: "Curated Sets", href: "/gifts/gift-sets", icon: "sparkle" },
      ],
    },
  },
  columns: [
    [
      {
        title: "By Recipient",
        items: [
          { label: "Gifts for Her", href: "/gifts/recipient/for-her" },
          { label: "Gifts for Him", href: "/gifts/recipient/for-him" },
          { label: "Gifts for Couples", href: "/gifts/recipient/for-couples" },
          { label: "Gifts for Kids", href: "/gifts/recipient/for-kids" },
          { label: "Gifts for Coworkers", href: "/gifts/recipient/for-team" },
        ],
      },
    ],
    [
      {
        title: "By Occasion",
        items: [
          { label: "Birthday Gifts", href: "/gifts/birthday" },
          { label: "Housewarming", href: "/gifts?occasion=housewarming" },
          { label: "Thank You Gifts", href: "/gifts?occasion=thank-you" },
        ],
      },
    ],
    [
      {
        title: "Gift Types",
        items: [
          { label: "Artisan Stationery Sets", href: "/gifts/stationery" },
          { label: "Personalised Keepsakes", href: "/gifts/keepsakes" },
          { label: "Mugs & Living", href: "/gifts?category=living" },
          { label: "Browse All Gifts", href: "/gifts" },
        ],
      },
    ],
  ],
};

export const BUSINESS_MEGA_MENU: MegaMenuData = {
  sidebar: {
    tools: {
      title: "Business Tools",
      items: [
        { label: "Bulk Card Ordering", href: "/business", icon: "layers" },
        { label: "Company Logo Customiser", href: "/business/business-cards", icon: "image" },
        { label: "Automated Mailing API", href: "/how-it-works#business", icon: "sparkles" },
      ],
    },
    featured: {
      title: "Solutions",
      items: [
        { label: "Employee Milestones", href: "/business/greeting-cards/automated-birthday", icon: "star" },
        { label: "Client Appreciation", href: "/business/greeting-cards/thank-you", icon: "gift" },
        { label: "Corporate Events", href: "/business/invitations", icon: "users" },
      ],
    },
  },
  columns: [
    [
      {
        title: "Corporate Cards",
        items: [
          { label: "Automated Employee Birthday", href: "/business/greeting-cards/automated-birthday" },
          { label: "Client Thank You", href: "/business/greeting-cards/thank-you" },
          { label: "Holiday Greetings", href: "/business/greeting-cards/holiday" },
          { label: "Work Anniversaries", href: "/business/greeting-cards/anniversary" },
        ],
      },
    ],
    [
      {
        title: "Branded Stationery",
        items: [
          { label: "Custom Business Cards", href: "/business/business-cards" },
          { label: "Event Invitations", href: "/business/invitations" },
          { label: "Browse All Business", href: "/business" },
        ],
      },
    ],
  ],
};
