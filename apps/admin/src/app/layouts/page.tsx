import { redirect } from "next/navigation";

/** Layouts are now made and managed in the Design studio. */
export default function LayoutsMovedPage() {
  redirect("/studio");
}
