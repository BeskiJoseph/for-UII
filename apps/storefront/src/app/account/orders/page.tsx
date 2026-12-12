"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { RequireUser } from "@/components/RequireUser";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { getLocalOrders, type DemoOrder } from "@/lib/demo-store";

function Orders() {
  const [orders, setOrders] = useState<DemoOrder[]>([]);

  useEffect(() => {
    setOrders(getLocalOrders());

    const handleUpdate = () => setOrders(getLocalOrders());
    window.addEventListener("orders-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("orders-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "My Account", href: "/account" }, { label: "My Orders" }]} />

        <div className="mt-6 flex flex-col justify-between gap-3 border-b border-[#ece2d8] pb-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
              My Orders &amp; Mailings
            </h1>
            <p className="mt-1 text-sm sm:text-base text-[#616876]">
              Real-time letterpress printing and postal delivery tracking.
            </p>
          </div>
          <span className="text-xs sm:text-sm font-semibold text-[#7d8492]">
            {orders.length} Total Orders
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-heading text-xl font-bold text-[#1e232e]">No orders placed yet</p>
            <p className="mt-1 text-sm text-[#737a88]">
              Once you place an order, you can track letterpress printing, wax sealing, and postal transit here.
            </p>
            <Link
              href="/cards"
              className="mt-6 inline-block rounded-full bg-[#b55233] px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs"
            >
              Start Designing Cards
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-5">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs hover:border-[#d9cbbe] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#ece2d8]">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="font-heading text-xl font-bold text-[#1e232e]">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          ord.status === "Delivered"
                            ? "bg-[#e8f1ec] text-[#2f5c42]"
                            : "bg-[#faece0] text-[#b55233]"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#737a88]">
                      Ordered {ord.date} · {ord.items.length} {ord.items.length === 1 ? "design" : "designs"}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="font-heading text-xl font-bold text-[#1e232e]">
                      ${ord.total.toFixed(2)}
                    </span>
                    {ord.trackingNumber && (
                      <p className="text-xs text-[#6e7584]">
                        Tracking: <strong className="font-mono text-[#242935]">{ord.trackingNumber}</strong>
                      </p>
                    )}
                  </div>
                </div>

                {/* Items & Link */}
                <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 overflow-x-auto">
                    {ord.items.map((item) => (
                      <div
                        key={item.id}
                        className="relative h-14 w-12 shrink-0 overflow-hidden rounded-md border border-[#e2d7ca] bg-white shadow-2xs"
                        title={item.title}
                      >
                        <Image src={item.image} alt={item.title} fill className="object-cover" />
                      </div>
                    ))}
                    <div className="text-xs text-[#525968] line-clamp-1">
                      {ord.items.map((i) => `${i.title} (${i.quantity}x)`).join(", ")}
                    </div>
                  </div>

                  <Link
                    href={`/account/orders/${ord.id}`}
                    className="shrink-0 rounded-full bg-[#1e232e] px-5 py-2 text-xs font-bold text-white hover:bg-black transition-colors text-center"
                  >
                    View Status &amp; Tracking →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <RequireUser>
      {() => <Orders />}
    </RequireUser>
  );
}
