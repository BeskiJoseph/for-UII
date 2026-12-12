import { redirect } from "next/navigation";

// "Templates" used to be a separate page. Starting styles now live on each card's page ("Design your own"),
// and finished designs are under "Ready-made designs". Old links and bookmarks land somewhere useful.
export default function TemplatesPage() {
  redirect("/cards");
}
