import type { Region } from "./catalogue";

/** Where a template is in its life. Only PUBLISHED templates are visible to customers. */
export const TEMPLATE_STATUSES = ["DRAFT", "SUBMITTED", "CHANGES_REQUESTED", "APPROVED", "REJECTED", "PUBLISHED", "UNPUBLISHED", "ARCHIVED"] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];

export const TEMPLATE_STATUS_LABEL: Record<TemplateStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Waiting for review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved, not live",
  REJECTED: "Rejected",
  PUBLISHED: "Live",
  UNPUBLISHED: "Taken offline",
  ARCHIVED: "Archived",
};

/**
 * Fonts a designer can use. These are STABLE names stored in saved designs and in each editable area's default
 * font. Every app maps the name to its own loaded font file, so the build-specific names Next generates never
 * leak into saved data. Keep in step with the customer editor's font list.
 */
export const DESIGN_FONTS = [
  "Fraunces",
  "Playfair Display",
  "DM Serif Display",
  "Lora",
  "Inter",
  "Poppins",
  "Montserrat",
  "Space Grotesk",
  "Caveat",
  "Pacifico",
] as const;
export type DesignFont = (typeof DESIGN_FONTS)[number];

/** One panel's canvas contents as saved by the studio. `objects` is Fabric.js JSON. */
export type PanelDocument = {
  /** Background colour behind everything, as #rrggbb. */
  bg: string;
  objects: unknown[];
};

/** A design as the studio sees it (admin API only; the public layout shape is `Layout`). */
export type StudioDesign = {
  id: string;
  productId: string;
  name: string;
  category: string | null;
  description: string | null;
  hasCover?: boolean;
  status: TemplateStatus;
  /** Goes up each time the designer resubmits after changes were requested. */
  version: number;
  reviewNote: string | null;
  /** Selling price per card, set by the admin. Null until priced. */
  price: Record<"US", { amount: number; currency: string }> | null;
  author: { id: string; name: string } | null;
  /** Which panels already have a flattened print-resolution background. */
  backgroundFiles: Record<string, string>;
  /** Which panels have uploaded artwork underneath the canvas. */
  artFiles: Record<string, string>;
  regions: Record<string, Region[]>;
  /** Only returned when a single design is opened (it can be large). */
  document?: Record<string, PanelDocument>;
  /** True when the template is live for customers (status PUBLISHED). */
  enabled: boolean;
  submittedAt: string | null;
  decidedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  createdAt: string;
};
