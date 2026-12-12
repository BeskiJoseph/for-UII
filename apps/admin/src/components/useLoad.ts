"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

/** Loads JSON from the API and lets the page reload it after an action. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>("GET", path));
      setError("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load this page.");
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}
