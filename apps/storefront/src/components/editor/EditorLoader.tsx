"use client";

import dynamic from "next/dynamic";
import type { Layout, Product, Template } from "@magicalmails/configuration";

// Fabric.js is only downloaded when someone opens the design studio.
const loading = () => <p className="p-10 text-center text-muted" role="status">Loading the design studio…</p>;
const Editor = dynamic(() => import("./Editor").then((m) => m.Editor), { ssr: false, loading });
const LayoutEditor = dynamic(() => import("./LayoutEditor").then((m) => m.LayoutEditor), { ssr: false, loading });

export function EditorLoader(props: { product: Product; template: Template | null; templateSlug: string; draftId?: string }) {
  return <Editor {...props} />;
}

/** A designer's finished card where the customer only fills in the marked boxes. */
export function LayoutEditorLoader(props: { product: Product; layout: Layout }) {
  return <LayoutEditor {...props} />;
}
