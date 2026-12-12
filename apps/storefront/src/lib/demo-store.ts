"use client";

import { useState, useEffect } from "react";
import type { AnyProduct } from "./dummy-catalogue";
import { getProductBySlug } from "./dummy-catalogue";

// -------------------------------------------------------------
// CART TYPES & HELPERS
// -------------------------------------------------------------

export interface CartItem {
  id: string; // unique item uuid in cart
  productId: string;
  productSlug: string;
  title: string;
  image: string;
  section: "cards" | "gifts" | "business";
  price: number;
  quantity: number;
  format?: string; // e.g. "Folded", "Flat", "Postcard"
  paper?: string; // e.g. "300 gsm Cotton Rag"
  personalizationText?: string;
  recipientName?: string;
}

export interface DemoOrder {
  id: string;
  orderNumber: string;
  date: string;
  status: "Placed" | "Printing" | "Addressed & Stamped" | "In Transit" | "Delivered";
  timeline: { step: string; date: string; completed: boolean }[];
  items: CartItem[];
  subtotal: number;
  shipping: number;
  tax: number;
  discount: number;
  total: number;
  shippingAddress: {
    fullName: string;
    street: string;
    apt?: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  };
  deliveryMethod: string;
  paymentMethod: string;
  trackingNumber?: string;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  addresses: {
    id: string;
    title: string;
    fullName: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    isDefault: boolean;
  }[];
  savedDesigns: {
    id: string;
    title: string;
    thumbnail: string;
    lastEdited: string;
    cardSlug: string;
  }[];
}

const DEFAULT_USER: DemoUser = {
  id: "usr_demo_101",
  name: "Alexandra Sterling",
  email: "alexandra.sterling@example.com",
  phone: "+1 (555) 349-8291",
  avatar: "/images/hero-display.png",
  addresses: [
    {
      id: "addr_1",
      title: "Home",
      fullName: "Alexandra Sterling",
      street: "742 Evergreen Terrace",
      city: "Springfield",
      state: "OR",
      zip: "97477",
      isDefault: true,
    },
    {
      id: "addr_2",
      title: "Studio / Office",
      fullName: "Aura Creative Co.",
      street: "100 Market St, Suite 400",
      city: "San Francisco",
      state: "CA",
      zip: "94105",
      isDefault: false,
    },
  ],
  savedDesigns: [
    {
      id: "des_1",
      title: "Thanksgiving Table Family Card",
      thumbnail: "/images/cards/grateful-for-you.svg",
      lastEdited: "Yesterday at 4:15 PM",
      cardSlug: "feeling-grateful-for-you",
    },
    {
      id: "des_2",
      title: "Corporate Client Appreciation",
      thumbnail: "/images/business/client-thank-you.svg",
      lastEdited: "Oct 28, 2026",
      cardSlug: "executive-client-thank-you-cards",
    },
  ],
};

const INITIAL_ORDERS: DemoOrder[] = [
  {
    id: "ord_9821",
    orderNumber: "MM-2026-9821",
    date: "November 1, 2026",
    status: "In Transit",
    trackingNumber: "9400 1118 9956 2038 4912 30",
    timeline: [
      { step: "Order Placed & Verified", date: "Nov 1, 10:24 AM", completed: true },
      { step: "Heavyweight Cotton Letterpress Printed", date: "Nov 2, 02:40 PM", completed: true },
      { step: "Custom Wax Sealed & Stamped", date: "Nov 2, 05:15 PM", completed: true },
      { step: "In Transit with USPS Priority", date: "Nov 3, 08:30 AM", completed: true },
      { step: "Out for Delivery", date: "Estimated Nov 5", completed: false },
    ],
    items: [
      {
        id: "item_ord_1",
        productId: "card-grateful-for-you",
        productSlug: "feeling-grateful-for-you",
        title: "Feeling Grateful For You",
        image: "/images/cards/grateful-for-you.svg",
        section: "cards",
        price: 4.50,
        quantity: 5,
        format: "Folded",
        paper: "300 gsm Cotton Rag",
      },
      {
        id: "item_ord_2",
        productId: "gift-artisan-stationery-box",
        productSlug: "artisan-embossed-stationery-set",
        title: "Artisan Embossed Stationery Set",
        image: "/images/gifts/stationery-box.svg",
        section: "gifts",
        price: 38.00,
        quantity: 1,
        format: "Monogrammed",
      },
    ],
    subtotal: 60.50,
    shipping: 0.00,
    tax: 4.84,
    discount: 5.00,
    total: 60.34,
    shippingAddress: {
      fullName: "Alexandra Sterling",
      street: "742 Evergreen Terrace",
      city: "Springfield",
      state: "OR",
      zip: "97477",
      country: "United States",
    },
    deliveryMethod: "Free Standard First-Class Mail (2-4 Days)",
    paymentMethod: "Visa ending in 4242",
  },
  {
    id: "ord_8410",
    orderNumber: "MM-2026-8410",
    date: "October 14, 2026",
    status: "Delivered",
    trackingNumber: "9400 1118 9956 1827 4930 11",
    timeline: [
      { step: "Order Placed", date: "Oct 14, 09:12 AM", completed: true },
      { step: "Printed & Quality Inspected", date: "Oct 14, 03:00 PM", completed: true },
      { step: "Dispatched", date: "Oct 15, 08:00 AM", completed: true },
      { step: "Delivered to Doorstep", date: "Oct 17, 01:45 PM", completed: true },
    ],
    items: [
      {
        id: "item_ord_3",
        productId: "card-birthday-botanical",
        productSlug: "botanical-birthday-celebration",
        title: "Wildflower Birthday Wish",
        image: "/images/cards/birthday-botanical.svg",
        section: "cards",
        price: 4.50,
        quantity: 2,
        format: "Folded",
      },
    ],
    subtotal: 9.00,
    shipping: 3.50,
    tax: 0.72,
    discount: 0,
    total: 13.22,
    shippingAddress: {
      fullName: "Alexandra Sterling",
      street: "742 Evergreen Terrace",
      city: "Springfield",
      state: "OR",
      zip: "97477",
      country: "United States",
    },
    deliveryMethod: "USPS Standard Mail",
    paymentMethod: "Mastercard ending in 8890",
  },
];

const INITIAL_CART_ITEMS: CartItem[] = [
  {
    id: "cart_item_sample_1",
    productId: "card-grateful-for-you",
    productSlug: "feeling-grateful-for-you",
    title: "Feeling Grateful For You",
    image: "/images/cards/grateful-for-you.svg",
    section: "cards",
    price: 4.50,
    quantity: 3,
    format: "Folded",
    paper: "300 gsm Cotton Rag",
  },
  {
    id: "cart_item_sample_2",
    productId: "gift-artisan-stationery-box",
    productSlug: "artisan-embossed-stationery-set",
    title: "Artisan Embossed Stationery Set",
    image: "/images/gifts/stationery-box.svg",
    section: "gifts",
    price: 38.00,
    quantity: 1,
    format: "Monogrammed A.M.",
  },
];

// -------------------------------------------------------------
// LOCAL STORAGE WRAPPERS & EVENTS
// -------------------------------------------------------------

const STORAGE_KEYS = {
  CART: "magicalmails_cart",
  FAVORITES: "magicalmails_favorites",
  USER: "magicalmails_user",
  ORDERS: "magicalmails_orders",
  RECENT_SEARCHES: "magicalmails_recent_searches",
};

export function getLocalCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CART);
    if (!raw) {
      // populate initial items for demo vibrancy
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(INITIAL_CART_ITEMS));
      return INITIAL_CART_ITEMS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_CART_ITEMS;
  }
}

export function saveLocalCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("cart-updated", { detail: { items } }));
  } catch {
    // Ignore storage errors
  }
}

export function addToLocalCart(item: Omit<CartItem, "id">): CartItem {
  const current = getLocalCart();
  const existingIdx = current.findIndex(
    (ci) => ci.productSlug === item.productSlug && ci.format === item.format && ci.paper === item.paper
  );

  let updated: CartItem[];
  let newItem: CartItem;

  if (existingIdx >= 0 && current[existingIdx]) {
    const existing = current[existingIdx]!;
    newItem = {
      ...existing,
      quantity: existing.quantity + item.quantity,
    };
    updated = [...current];
    updated[existingIdx] = newItem;
  } else {
    newItem = {
      ...item,
      id: `cart_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    };
    updated = [newItem, ...current];
  }

  saveLocalCart(updated);
  return newItem;
}

export function updateLocalCartQty(id: string, quantity: number) {
  const current = getLocalCart();
  const updated = current
    .map((item) => (item.id === id ? { ...item, quantity: Math.max(1, quantity) } : item))
    .filter((item) => item.quantity > 0);
  saveLocalCart(updated);
}

export function removeFromLocalCart(id: string) {
  const current = getLocalCart();
  const updated = current.filter((item) => item.id !== id);
  saveLocalCart(updated);
}

export function clearLocalCart() {
  saveLocalCart([]);
}

// -------------------------------------------------------------
// FAVORITES HELPERS
// -------------------------------------------------------------

export function getLocalFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
    if (!raw) {
      const initial = ["card-grateful-for-you", "card-thanksgiving-turkey", "gift-artisan-stationery-box"];
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function toggleLocalFavorite(productId: string): boolean {
  const favs = getLocalFavorites();
  const exists = favs.includes(productId);
  const updated = exists ? favs.filter((id) => id !== productId) : [...favs, productId];
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("favorites-updated", { detail: { ids: updated } }));
  }
  return !exists;
}

// -------------------------------------------------------------
// USER & ORDERS HELPERS
// -------------------------------------------------------------

export function getLocalUser(): DemoUser {
  if (typeof window === "undefined") return DEFAULT_USER;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(DEFAULT_USER));
      return DEFAULT_USER;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_USER;
  }
}

export function saveLocalUser(user: DemoUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  window.dispatchEvent(new CustomEvent("user-updated", { detail: { user } }));
}

export function getLocalOrders(): DemoOrder[] {
  if (typeof window === "undefined") return INITIAL_ORDERS;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ORDERS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(INITIAL_ORDERS));
      return INITIAL_ORDERS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_ORDERS;
  }
}

export function createLocalOrder(order: Omit<DemoOrder, "id" | "orderNumber" | "date" | "status" | "timeline">): DemoOrder {
  const orders = getLocalOrders();
  const randNum = Math.floor(1000 + Math.random() * 9000);
  const newOrder: DemoOrder = {
    ...order,
    id: `ord_${Date.now()}`,
    orderNumber: `MM-2026-${randNum}`,
    date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    status: "Placed",
    timeline: [
      { step: "Order Received", date: "Just now", completed: true },
      { step: "Scheduled for Printing", date: "Today", completed: false },
      { step: "Addressing & Postage", date: "Tomorrow", completed: false },
      { step: "Delivery to Doorstep", date: "3-5 business days", completed: false },
    ],
  };

  const updated = [newOrder, ...orders];
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("orders-updated", { detail: { orders: updated } }));
  }
  clearLocalCart();
  return newOrder;
}

// -------------------------------------------------------------
// RECENT SEARCHES HELPERS
// -------------------------------------------------------------

export function getRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECENT_SEARCHES);
    return raw ? JSON.parse(raw) : ["Thanksgiving", "Wildflowers", "Letterpress", "Birthday"];
  } catch {
    return ["Thanksgiving", "Wildflowers", "Letterpress"];
  }
}

export function addRecentSearch(query: string) {
  if (!query.trim() || typeof window === "undefined") return;
  const current = getRecentSearches().filter((q) => q.toLowerCase() !== query.toLowerCase().trim());
  const updated = [query.trim(), ...current].slice(0, 6);
  localStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES, JSON.stringify(updated));
}

// -------------------------------------------------------------
// REACT HOOKS
// -------------------------------------------------------------

export function useLocalCart() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setItems(getLocalCart());
    setIsLoaded(true);

    const handleUpdate = () => setItems(getLocalCart());
    window.addEventListener("cart-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("cart-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return {
    items,
    isLoaded,
    totalCount,
    subtotal,
    addItem: addToLocalCart,
    updateQty: updateLocalCartQty,
    removeItem: removeFromLocalCart,
    clearCart: clearLocalCart,
  };
}
