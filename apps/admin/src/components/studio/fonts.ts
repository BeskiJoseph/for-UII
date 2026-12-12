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
import type { DesignFont } from "@magicalmails/configuration";

/**
 * The studio's fonts. next/font needs literal options in every call, and gives each font a build-specific
 * name, so we keep a map from the STABLE name stored in designs (for example "Playfair Display") to the
 * name the browser actually knows it by. Anything saved or sent to the server uses the stable name.
 */
const fraunces = Fraunces({ subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600"], display: "swap", preload: false });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], display: "swap", preload: false });
const caveat = Caveat({ subsets: ["latin"], display: "swap", preload: false });
const pacifico = Pacifico({ subsets: ["latin"], weight: "400", display: "swap", preload: false });

/** next/font gives "'__Name_abc123', '__Name_Fallback_abc123'"; the canvas needs the real face only. */
const real = (f: { style: { fontFamily: string } }) => f.style.fontFamily.split(",")[0]!.replace(/['"]/g, "").trim();

const RUNTIME: Record<DesignFont, string> = {
  Fraunces: real(fraunces),
  "Playfair Display": real(playfair),
  "DM Serif Display": real(dmSerif),
  Lora: real(lora),
  Inter: real(inter),
  Poppins: real(poppins),
  Montserrat: real(montserrat),
  "Space Grotesk": real(spaceGrotesk),
  Caveat: real(caveat),
  Pacifico: real(pacifico),
};

const STABLE = Object.fromEntries(Object.entries(RUNTIME).map(([stable, runtime]) => [runtime, stable])) as Record<string, DesignFont>;

/** Stable name -> the name the canvas must use. Unknown names pass through unchanged. */
export const toRuntimeFont = (name: string) => RUNTIME[name as DesignFont] ?? name;
/** Canvas name -> stable name to store. Unknown names pass through unchanged. */
export const toStableFont = (name: string) => STABLE[name] ?? name;

/** Makes sure every studio font is downloaded, so text measures and renders correctly. */
export async function loadStudioFonts(): Promise<void> {
  await Promise.all(Object.values(RUNTIME).map((family) => document.fonts.load(`16px "${family}"`).catch(() => [])));
}
