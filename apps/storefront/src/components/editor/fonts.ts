import {
  Caveat,
  DM_Serif_Display,
  Fraunces,
  Inter,
  Lora,
  Montserrat,
  Pacifico,
  Playfair_Display,
  Poppins,
  Space_Grotesk,
} from "next/font/google";

/**
 * Editor font list (SAMPLE, all open licence). Loaded only on the design route, so the rest of the site stays light.
 * next/font requires literal options in every call (no spreading), so each is written out.
 * `family` is the generated @font-face name that the canvas must use verbatim.
 */
const fraunces = Fraunces({ subsets: ["latin"], display: "swap", preload: false });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false });
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const caveat = Caveat({ subsets: ["latin"], display: "swap", preload: false });
const pacifico = Pacifico({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600"], display: "swap", preload: false });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], display: "swap", preload: false });

function family(f: { style: { fontFamily: string } }): string {
  // next/font gives "'__Name_abc123', '__Name_Fallback_abc123'"; the canvas needs the real face only.
  return f.style.fontFamily.split(",")[0]!.replace(/['"]/g, "").trim();
}

export const editorFonts = [
  { label: "Fraunces", family: family(fraunces) },
  { label: "Playfair Display", family: family(playfair) },
  { label: "DM Serif Display", family: family(dmSerif) },
  { label: "Lora", family: family(lora) },
  { label: "Inter", family: family(inter) },
  { label: "Poppins", family: family(poppins) },
  { label: "Montserrat", family: family(montserrat) },
  { label: "Space Grotesk", family: family(spaceGrotesk) },
  { label: "Caveat (handwritten)", family: family(caveat) },
  { label: "Pacifico (script)", family: family(pacifico) },
] as const;
