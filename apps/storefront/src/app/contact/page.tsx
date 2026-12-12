"use client";

import { useState } from "react";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("Order Status & Tracking");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name && email && message) {
      setSubmitted(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1140px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Contact Us" }]} />

        <div className="mt-6 max-w-2xl border-b border-[#ece2d8] pb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[#556b57]">
            We&apos;re Here to Help
          </p>
          <h1 className="font-heading mt-2 text-3xl sm:text-5xl font-bold tracking-tight text-[#1a1f2c]">
            Get in Touch
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#616876]">
            Have a question about custom wedding suites, bulk corporate mailing, or an existing order? Our concierge team responds within 4 hours.
          </p>
        </div>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
          {/* Contact Form */}
          <div className="rounded-3xl border border-[#ece2d8] bg-[#fffcf8] p-6 sm:p-8 shadow-2xs">
            {submitted ? (
              <div className="py-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e8f1ec] text-[#2f5c42] mb-3">
                  ✓
                </div>
                <h2 className="font-heading text-2xl font-bold text-[#1e232e]">
                  Message Received!
                </h2>
                <p className="mt-1.5 text-sm text-[#666d7c] max-w-md mx-auto">
                  Thank you, <strong>{name}</strong>. A Magical Mails specialist will review your note and reply to <strong>{email}</strong> shortly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setMessage("");
                  }}
                  className="mt-6 rounded-full bg-[#b55233] px-6 py-2.5 text-xs font-bold text-white shadow-xs"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Eleanor Vance"
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2.5 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="eleanor@example.com"
                      className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2.5 text-sm focus:border-[#b55233] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Inquiry Topic
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2.5 text-sm focus:border-[#b55233] focus:outline-none"
                  >
                    <option>Order Status &amp; Tracking</option>
                    <option>Bulk Business &amp; Corporate Gifting</option>
                    <option>Artist Collaboration &amp; Submissions</option>
                    <option>Custom Wedding Suite Design</option>
                    <option>Paper Quality &amp; Sample Pack Request</option>
                    <option>Other Questions</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help make your message special?"
                    className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white p-3.5 text-sm focus:border-[#b55233] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="rounded-full bg-[#b55233] px-8 py-3.5 text-sm font-bold text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
                >
                  Send Message
                </button>
              </form>
            )}
          </div>

          {/* Direct Contact Cards */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <h3 className="font-heading text-lg font-bold text-[#1e232e]">Email Concierge</h3>
              <p className="mt-1 text-xs text-[#6e7584]">Direct inbox for client support:</p>
              <a
                href="mailto:support@magicalmails.com"
                className="mt-2 block text-sm font-bold text-[#b55233] underline"
              >
                support@magicalmails.com
              </a>
              <p className="mt-1 text-[11px] text-[#8e95a5]">Response time: Under 4 hours</p>
            </div>

            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <h3 className="font-heading text-lg font-bold text-[#1e232e]">Studio Hours</h3>
              <div className="mt-2 space-y-1 text-xs text-[#525968]">
                <p>Monday – Friday: 8:00 AM – 6:00 PM EST</p>
                <p>Saturday: 10:00 AM – 3:00 PM EST</p>
                <p>Sunday: Studio Closed (Printing queue operates 24/7)</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-6 shadow-2xs">
              <h3 className="font-heading text-lg font-bold text-[#1e232e]">Corporate Headquarters</h3>
              <p className="mt-2 text-xs text-[#525968] leading-relaxed">
                Magical Mails Studio<br />
                500 Sansome Street, Suite 300<br />
                San Francisco, CA 94111
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
