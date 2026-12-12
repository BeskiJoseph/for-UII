"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";
import { addToLocalCart } from "@/lib/demo-store";

export default function UploadImagePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [imagePreview, setImagePreview] = useState<string>("/images/hero-display.png");
  const [imageName, setImageName] = useState<string>("Sample Autumn Family Photo");
  const [format, setFormat] = useState<"Folded" | "Flat" | "Postcard">("Folded");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [paper, setPaper] = useState<string>("300 gsm Cotton Rag");
  const [zoom, setZoom] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [addedNotice, setAddedNotice] = useState<boolean>(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setImagePreview(reader.result as string);
        setImageName(file.name);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        setImagePreview(reader.result as string);
        setImageName(file.name);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddToCart = () => {
    addToLocalCart({
      productId: "custom-uploaded-card",
      productSlug: "custom-uploaded-card",
      title: `Custom Photo Card (${imageName})`,
      image: imagePreview,
      section: "cards",
      price: 4.50,
      quantity: 1,
      format,
      paper,
    });
    setAddedNotice(true);
    setTimeout(() => {
      router.push("/cart");
    }, 800);
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e]">
      <div className="mx-auto max-w-[1340px] px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Cards", href: "/cards" }, { label: "Upload Your Photo" }]} />

        <div className="mt-6 border-b border-[#ece2d8] pb-5">
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1f2c]">
            Upload an Image
          </h1>
          <p className="mt-1 text-sm sm:text-base text-[#616876]">
            Upload your favorite photographs or custom design to create a printed heirloom card.
          </p>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          {/* Left Column: Interactive Image Studio / Preview */}
          <div className="flex flex-col items-center">
            {/* Visual Card Stage */}
            <div className="relative flex aspect-square w-full max-w-[540px] items-center justify-center rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-8 shadow-sm">
              <div
                className={`relative overflow-hidden rounded-md shadow-xl transition-all duration-300 bg-white border border-[#e5dcce] ${
                  orientation === "landscape" ? "aspect-[7/5] w-[95%]" : "aspect-[5/7] w-[75%]"
                }`}
              >
                {/* Image under zoom/rotation */}
                <div
                  className="relative h-full w-full overflow-hidden flex items-center justify-center"
                  style={{ transform: `scale(${zoom / 100}) rotate(${rotation}deg)` }}
                >
                  <Image
                    src={imagePreview}
                    alt="Uploaded user preview"
                    fill
                    className="object-cover object-center"
                    unoptimized
                  />
                </div>

                {/* Subtle bleed guideline overlay */}
                <div className="pointer-events-none absolute inset-2.5 rounded-sm border border-dashed border-white/50" />
              </div>
            </div>

            {/* Canvas Controls: Zoom & Rotate */}
            <div className="mt-5 w-full max-w-[540px] rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-4 flex items-center justify-between gap-6 shadow-2xs">
              <div className="flex-1 flex items-center gap-3">
                <span className="text-xs font-bold text-[#79808f]">Zoom:</span>
                <input
                  type="range"
                  min="80"
                  max="160"
                  value={zoom}
                  onChange={(e) => setZoom(parseInt(e.target.value))}
                  className="w-full accent-[#b55233]"
                />
                <span className="text-xs font-bold text-[#1e232e] w-8">{zoom}%</span>
              </div>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="flex items-center gap-1.5 rounded-full border border-[#d5cac0] bg-white px-3 py-1 text-xs font-bold text-[#2e3441] hover:bg-[#faf4ed]"
              >
                <span>Rotate 90°</span>
              </button>
            </div>
          </div>

          {/* Right Column: Configuration & Upload Area */}
          <div className="space-y-6">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
                isDragging
                  ? "border-[#b55233] bg-[#faece0]"
                  : "border-[#d8ccbe] bg-[#fffcf8] hover:border-[#b55233] hover:bg-[#fcf7f1]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f4e8dc] text-[#b55233] mb-3">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="text-sm font-bold text-[#1e232e]">
                Click or drag &amp; drop your image here
              </p>
              <p className="mt-1 text-xs text-[#79808f]">
                Supports JPG, PNG, WEBP, or HEIC up to 25MB
              </p>
              <p className="mt-2 text-xs font-semibold text-[#b55233] underline">
                Selected: {imageName}
              </p>
            </div>

            {/* Card Format Selector */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                1. Select Card Format
              </label>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(["Folded", "Flat", "Postcard"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`rounded-xl border py-2.5 text-center text-xs font-semibold transition-all ${
                      format === fmt
                        ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e]"
                        : "border-[#e0d6c9] bg-[#fffaf5] text-[#2c3340] hover:bg-[#f6eee2]"
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                2. Card Orientation
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  { id: "portrait" as const, label: "Portrait (Vertical)" },
                  { id: "landscape" as const, label: "Landscape (Horizontal)" },
                ].map((ori) => (
                  <button
                    key={ori.id}
                    type="button"
                    onClick={() => setOrientation(ori.id)}
                    className={`rounded-xl border py-2 text-center text-xs font-semibold transition-all ${
                      orientation === ori.id
                        ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e]"
                        : "border-[#e0d6c9] bg-[#fffaf5] text-[#2c3340] hover:bg-[#f6eee2]"
                    }`}
                  >
                    {ori.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Paper Type */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                3. Paper Stock
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  "300 gsm Cotton Rag",
                  "350 gsm Silk Matte",
                  "Pearl Shimmer Finish",
                  "100% Recycled Kraft",
                ].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPaper(p)}
                    className={`rounded-xl border p-2.5 text-left text-xs font-semibold transition-all ${
                      paper === p
                        ? "border-[#1e232e] bg-[#f5f1c9] text-[#1e232e]"
                        : "border-[#e0d6c9] bg-[#fffaf5] text-[#2c3340] hover:bg-[#f6eee2]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Action CTAs */}
            <div className="pt-4 border-t border-[#ece2d8] space-y-3">
              <button
                type="button"
                onClick={handleAddToCart}
                className="w-full rounded-full bg-[#b55233] py-3.5 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                Add Custom Card to Cart ($4.50)
              </button>

              <Link
                href="/design/classic-flat-5x7"
                className="block w-full text-center rounded-full border border-[#1e232e] bg-transparent py-3.5 px-6 text-sm font-bold text-[#1e232e] hover:bg-black/5"
              >
                Open in Full Card Designer →
              </Link>

              {addedNotice && (
                <div className="rounded-xl bg-[#e8f1ec] p-3 text-center text-xs font-semibold text-[#2f5c42]">
                  ✓ Card created and added to your cart! Redirecting...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
