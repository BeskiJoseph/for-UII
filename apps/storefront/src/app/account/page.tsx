"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { RequireUser } from "@/components/RequireUser";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import {
  getLocalUser,
  saveLocalUser,
  getLocalOrders,
  getLocalFavorites,
  type DemoUser,
  type DemoOrder,
} from "@/lib/demo-store";

function AccountDashboard() {
  const [user, setUser] = useState<DemoUser>(getLocalUser());
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const [favoritesCount, setFavoritesCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<"overview" | "orders" | "addresses" | "designs" | "settings">("overview");

  // Edit profile state
  const [isEditing, setIsEditing] = useState(false);
  const [nameInput, setNameInput] = useState(user.name);
  const [emailInput, setEmailInput] = useState(user.email);
  const [phoneInput, setPhoneInput] = useState(user.phone || "");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setUser(getLocalUser());
    setOrders(getLocalOrders());
    setFavoritesCount(getLocalFavorites().length);
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: DemoUser = {
      ...user,
      name: nameInput,
      email: emailInput,
      phone: phoneInput,
    };
    setUser(updated);
    saveLocalUser(updated);
    setIsEditing(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "My Account" }]} />

        {/* Profile Header Banner */}
        <div className="mt-6 rounded-3xl border border-[#ece2d8] bg-[#fffcf8] p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#1e232e] text-2xl font-bold uppercase tracking-wider text-white shadow-xs">
                {user.name.charAt(0)}
              </div>
              <div>
                <span className="inline-block rounded-full bg-[#faece0] px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase text-[#b55233]">
                  VIP Collector
                </span>
                <h1 className="font-heading mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#1a1f2c]">
                  {user.name}
                </h1>
                <p className="text-xs sm:text-sm text-[#6f7685]">
                  {user.email} · {user.phone}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsEditing(!isEditing)}
                className="rounded-full border border-[#d5cac0] bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-[#1e232e] hover:bg-[#faf4ec] transition-colors"
              >
                {isEditing ? "Cancel" : "Edit Profile"}
              </button>
              <Link
                href="/cards"
                className="rounded-full bg-[#b55233] px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-[#9e4327] transition-colors"
              >
                Create New Card
              </Link>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#ece2d8] pt-6">
            <div className="rounded-xl border border-[#ece2d8] bg-[#fffaf5] p-3.5 text-center">
              <p className="text-2xl font-bold text-[#1e232e]">{orders.length}</p>
              <p className="text-xs text-[#7d8492]">Orders Placed</p>
            </div>
            <div className="rounded-xl border border-[#ece2d8] bg-[#fffaf5] p-3.5 text-center">
              <p className="text-2xl font-bold text-[#1e232e]">{user.savedDesigns.length}</p>
              <p className="text-xs text-[#7d8492]">Saved Designs</p>
            </div>
            <div className="rounded-xl border border-[#ece2d8] bg-[#fffaf5] p-3.5 text-center">
              <p className="text-2xl font-bold text-[#b55233]">{favoritesCount}</p>
              <p className="text-xs text-[#7d8492]">Favorites</p>
            </div>
            <div className="rounded-xl border border-[#ece2d8] bg-[#fffaf5] p-3.5 text-center">
              <p className="text-2xl font-bold text-[#2f5c42]">{user.addresses.length}</p>
              <p className="text-xs text-[#7d8492]">Saved Addresses</p>
            </div>
          </div>
        </div>

        {/* Edit Profile Form Popup/Drawer */}
        {isEditing && (
          <div className="mt-6 rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-sm animate-in fade-in">
            <h2 className="font-heading text-lg font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
              Edit Customer Information
            </h2>
            <form onSubmit={handleSaveProfile} className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3 pt-2">
                <button
                  type="submit"
                  className="rounded-full bg-[#b55233] px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs"
                >
                  Save Profile Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {savedNotice && (
          <div className="mt-4 rounded-xl bg-[#e8f1ec] p-3 text-xs font-semibold text-[#2f5c42]">
            ✓ Profile changes successfully saved!
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mt-8 border-b border-[#ece2d8] flex gap-4 overflow-x-auto">
          {[
            { id: "overview" as const, label: "Overview" },
            { id: "orders" as const, label: `My Orders (${orders.length})` },
            { id: "addresses" as const, label: "Saved Addresses" },
            { id: "designs" as const, label: `Saved Designs (${user.savedDesigns.length})` },
            { id: "settings" as const, label: "Account Settings" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 py-3 px-2 text-sm font-bold whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? "border-[#b55233] text-[#b55233]"
                  : "border-transparent text-[#656c7b] hover:text-[#1e232e]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="mt-8">
          {/* 1. OVERVIEW & RECENT ORDERS */}
          {(activeTab === "overview" || activeTab === "orders") && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-[#ece2d8]">
                <h2 className="font-heading text-xl font-bold text-[#1e232e]">
                  Recent Orders &amp; Delivery Tracking
                </h2>
                <Link
                  href="/account/orders"
                  className="text-xs font-semibold text-[#b55233] hover:underline"
                >
                  View Full Orders Archive →
                </Link>
              </div>

              {orders.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#7d8492]">
                  No orders recorded yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs hover:border-[#d9cbbe] transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#ece2d8]">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-heading text-lg font-bold text-[#1e232e]">
                              {ord.orderNumber}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                ord.status === "Delivered"
                                  ? "bg-[#e8f1ec] text-[#2f5c42]"
                                  : "bg-[#faece0] text-[#b55233]"
                              }`}
                            >
                              {ord.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#737a88]">
                            Placed on {ord.date} · {ord.items.length} {ord.items.length === 1 ? "design" : "designs"}
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <span className="text-lg font-bold text-[#1e232e]">
                            ${ord.total.toFixed(2)}
                          </span>
                          {ord.trackingNumber && (
                            <p className="text-xs text-[#737a88]">
                              Tracking: <strong className="font-mono text-[#242935]">{ord.trackingNumber}</strong>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Items Row */}
                      <div className="mt-4 flex flex-wrap gap-4 items-center justify-between">
                        <div className="flex items-center gap-3">
                          {ord.items.map((item) => (
                            <div
                              key={item.id}
                              className="relative h-14 w-12 overflow-hidden rounded-md border border-[#e2d7ca] bg-white shadow-2xs"
                              title={item.title}
                            >
                              <Image src={item.image} alt={item.title} fill className="object-cover" />
                            </div>
                          ))}
                          <span className="text-xs text-[#6e7584]">
                            {ord.items.map((i) => i.title).join(", ")}
                          </span>
                        </div>

                        <Link
                          href={`/account/orders/${ord.id}`}
                          className="rounded-full border border-[#d5cac0] bg-white px-4 py-1.5 text-xs font-bold text-[#1e232e] hover:bg-[#f6eee2] transition-colors"
                        >
                          View Order Details →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. SAVED ADDRESSES */}
          {activeTab === "addresses" && (
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#ece2d8]">
                <h2 className="font-heading text-xl font-bold text-[#1e232e]">
                  Saved Delivery Addresses
                </h2>
                <button
                  type="button"
                  className="rounded-full bg-[#b55233] px-4 py-1.5 text-xs font-bold text-white shadow-xs"
                >
                  + Add New Address
                </button>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {user.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-heading text-base font-bold text-[#1e232e]">
                        {addr.title}
                      </h3>
                      {addr.isDefault && (
                        <span className="rounded-full bg-[#f3eae0] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#735c49]">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="mt-3 text-xs sm:text-sm text-[#5a6170] space-y-0.5">
                      <p className="font-semibold text-[#1e232e]">{addr.fullName}</p>
                      <p>{addr.street}</p>
                      <p>{addr.city}, {addr.state} {addr.zip}</p>
                      <p>United States</p>
                    </div>
                    <div className="mt-4 flex gap-3 text-xs font-semibold text-[#b55233]">
                      <button type="button" className="hover:underline">Edit</button>
                      <span>·</span>
                      <button type="button" className="hover:underline">Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. SAVED DESIGNS */}
          {activeTab === "designs" && (
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#ece2d8]">
                <h2 className="font-heading text-xl font-bold text-[#1e232e]">
                  Saved Card Drafts &amp; Templates
                </h2>
                <Link
                  href="/cards"
                  className="rounded-full bg-[#b55233] px-4 py-1.5 text-xs font-bold text-white shadow-xs"
                >
                  + Start New Design
                </Link>
              </div>

              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {user.savedDesigns.map((des) => (
                  <div
                    key={des.id}
                    className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-4 shadow-2xs flex flex-col justify-between"
                  >
                    <div className="relative aspect-[5/4] w-full overflow-hidden rounded-xl border border-[#e2d8cb] bg-white">
                      <Image src={des.thumbnail} alt={des.title} fill className="object-cover" />
                    </div>
                    <div className="mt-3">
                      <h3 className="font-heading text-sm font-bold text-[#1e232e] line-clamp-1">
                        {des.title}
                      </h3>
                      <p className="text-[11px] text-[#7d8492]">Last edited: {des.lastEdited}</p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <Link
                        href={`/design/classic-flat-5x7?draft=${des.id}`}
                        className="flex-1 text-center rounded-full bg-[#1e232e] py-2 text-xs font-bold text-white hover:bg-black transition-colors"
                      >
                        Resume Editing
                      </Link>
                      <Link
                        href={`/product/${des.cardSlug}`}
                        className="rounded-full border border-[#d5cac0] px-3 py-2 text-xs font-semibold text-[#1e232e] hover:bg-[#f6eee2]"
                      >
                        Details
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. SETTINGS */}
          {activeTab === "settings" && (
            <div className="max-w-xl space-y-6">
              <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
                <h2 className="font-heading text-lg font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
                  Password &amp; Security
                </h2>
                <form className="mt-4 space-y-3.5">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      Current Password
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      className="mt-1 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      New Password
                    </label>
                    <input
                      type="password"
                      placeholder="Minimum 8 characters"
                      className="mt-1 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    className="rounded-full bg-[#1e232e] px-6 py-2 text-xs font-bold text-white hover:bg-black"
                  >
                    Update Password
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
                <h2 className="font-heading text-lg font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
                  Notification Preferences
                </h2>
                <div className="mt-4 space-y-3 text-xs sm:text-sm text-[#4b5262]">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" defaultChecked className="rounded text-[#b55233] focus:ring-[#b55233]" />
                    <span>Send printing and postal tracking updates via SMS</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" defaultChecked className="rounded text-[#b55233] focus:ring-[#b55233]" />
                    <span>Upcoming birthday and anniversary reminder alerts</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" defaultChecked className="rounded text-[#b55233] focus:ring-[#b55233]" />
                    <span>Quarterly artist collection catalogues and discounts</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <RequireUser>
      {() => <AccountDashboard />}
    </RequireUser>
  );
}
