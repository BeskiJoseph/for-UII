import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "How it works" };

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl font-semibold md:text-5xl">How it works</h1>
      <ol className="mt-8 space-y-6">
        {[
          ["Pick a design", "Choose a ready-made design by one of our designers, or pick a card size (flat, folded or postcard) to design from scratch. Prices show in your country's currency."],
          ["Make it yours", "On a ready-made design you add your own words and photos in the boxes provided. Designing from scratch, you can also add stickers and shapes. Your draft saves on this device as you go."],
          ["Check the proof", "Review every panel exactly as it will print, with trim and safe-area guides."],
          ["We print and post", "Your card is printed on quality paper and posted within India or within Canada."],
        ].map(([t, b], i) => (
          <li key={t} className="card p-5">
            <h2 className="text-2xl font-semibold"><span className="mr-2 text-primary">{i + 1}.</span>{t}</h2>
            <p className="mt-1 text-muted">{b}</p>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/designs" className="btn btn-primary">Browse ready-made designs</Link>
        <Link href="/cards" className="btn btn-secondary">Design your own</Link>
      </div>
    </div>
  );
}
