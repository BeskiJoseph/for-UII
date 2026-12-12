"use client";

import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RequireUser } from "@/components/RequireUser";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { getLocalOrders, type DemoOrder } from "@/lib/demo-store";

function OrderDetail() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;

  const [order, setOrder] = useState<DemoOrder | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const all = getLocalOrders();
    const found = all.find((o) => o.id === orderId || o.orderNumber === orderId) || all[0];
    setOrder(found || null);
    setIsLoaded(true);
  }, [orderId]);

  if (!isLoaded) {
    return <div className="py-20 text-center text-sm text-[#7d8492]">Loading order details...</div>;
  }

  if (!order) {
    return (
      <div className="py-20 text-center">
        <h1 className="font-heading text-2xl font-bold">Order not found</h1>
        <Link href="/account/orders" className="mt-4 inline-block text-sm text-[#b55233] underline">
          Back to all orders
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "My Account", href: "/account" },
            { label: "My Orders", href: "/account/orders" },
            { label: order.orderNumber },
          ]}
        />

        {/* Header */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#ece2d8] pb-5">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-heading text-3xl font-bold tracking-tight text-[#1a1f2c]">
                Order {order.orderNumber}
              </h1>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  order.status === "Delivered"
                    ? "bg-[#e8f1ec] text-[#2f5c42]"
                    : "bg-[#faece0] text-[#b55233]"
                }`}
              >
                {order.status}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-[#6f7685]">
              Placed on {order.date} · Paid via {order.paymentMethod}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <span className="font-heading text-2xl font-bold text-[#1e232e]">
              ${order.total.toFixed(2)}
            </span>
            <p className="text-xs text-[#7d8492]">All taxes &amp; postage included</p>
          </div>
        </div>

        {/* Timeline tracker */}
        <div className="mt-8 rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
          <h2 className="font-heading text-lg font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
            Production &amp; Postal Timeline
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-4">
            {order.timeline.map((item, idx) => (
              <div key={idx} className="relative flex flex-col items-start">
                <div className="flex items-center gap-2">
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                      item.completed
                        ? "bg-[#2f5c42] text-white"
                        : "bg-[#e8decf] text-[#7d725f]"
                    }`}
                  >
                    {item.completed ? "✓" : idx + 1}
                  </div>
                  <span className="text-[11px] font-bold text-[#7d8492]">{item.date}</span>
                </div>
                <p className="mt-2 text-xs font-bold text-[#1e232e] leading-snug">
                  {item.step}
                </p>
              </div>
            ))}
          </div>

          {order.trackingNumber && (
            <div className="mt-6 rounded-xl bg-[#f5ede3] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span>
                Carrier: <strong>USPS First-Class Certified</strong> · Tracking Number:{" "}
                <strong className="font-mono">{order.trackingNumber}</strong>
              </span>
              <a
                href={`https://tools.usps.com/go/TrackConfirmAction?tLabels=${order.trackingNumber}`}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#b55233] underline hover:text-[#8e381f]"
              >
                Track on USPS.com ↗
              </a>
            </div>
          )}
        </div>

        {/* 2-Column layout: Ordered Items vs Shipping info */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
          {/* Ordered items */}
          <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
            <h2 className="font-heading text-lg font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
              Ordered Designs ({order.items.length})
            </h2>
            <div className="divide-y divide-[#ece2d8]">
              {order.items.map((item) => (
                <div key={item.id} className="py-4 flex gap-4 items-center">
                  <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md border border-[#e0d6c8] bg-white shadow-2xs">
                    <Image src={item.image} alt={item.title} fill className="object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-[#1e232e] truncate">{item.title}</h3>
                    <p className="text-xs text-[#717887]">
                      {item.format} · {item.paper || "Standard Silk"} · Qty: {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#1e232e]">
                    ${(item.price * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            {/* Price breakdown */}
            <div className="mt-6 border-t border-[#ece2d8] pt-4 space-y-2 text-xs text-[#596070]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold text-[#1e232e]">${order.subtotal.toFixed(2)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-[#2f5c42]">
                  <span>Discount</span>
                  <span className="font-semibold">-${order.discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-semibold text-[#1e232e]">
                  {order.shipping === 0 ? "FREE" : `$${order.shipping.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Sales Tax</span>
                <span className="font-semibold text-[#1e232e]">${order.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-[#ece2d8] pt-2 text-sm font-bold text-[#1e232e]">
                <span>Total Paid</span>
                <span>${order.total.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Shipping destination & Help */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <h2 className="font-heading text-lg font-bold text-[#1e232e] pb-3 border-b border-[#ece2d8]">
                Delivery Destination
              </h2>
              <div className="mt-3 text-xs sm:text-sm text-[#4e5564] space-y-1">
                <p className="font-bold text-[#1e232e]">{order.shippingAddress.fullName}</p>
                <p>{order.shippingAddress.street}</p>
                {order.shippingAddress.apt && <p>{order.shippingAddress.apt}</p>}
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.zip}
                </p>
                <p>{order.shippingAddress.country}</p>
              </div>

              <div className="mt-4 pt-4 border-t border-[#ece2d8]">
                <p className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  Delivery Method
                </p>
                <p className="mt-1 text-xs font-semibold text-[#1e232e]">
                  {order.deliveryMethod}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e5dcd1] bg-[#fffaf5] p-5 text-xs text-[#6e7584]">
              <p className="font-bold text-[#1e232e]">Need assistance with this order?</p>
              <p className="mt-1">
                Our support desk is on hand to help with address updates or reprints.
              </p>
              <Link href="/contact" className="mt-3 inline-block font-bold text-[#b55233] underline">
                Contact Customer Care →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetailsPage() {
  return (
    <RequireUser>
      {() => <OrderDetail />}
    </RequireUser>
  );
}
