"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export default function RuangBaca({ words, children }: { words: number; children: ReactNode }) {
  const [large, setLarge] = useState(false);
  return (
    <div className="mx-auto mb-6 w-full min-w-0 max-w-[68ch]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-bc-line pb-3">
        <span className="text-sm text-bc-text-2">
          {words} kata · sekitar {Math.max(1, Math.ceil(words / 200))} menit
        </span>
        <Button type="button" variant={large ? "soft" : "secondary"} size="sm"
          aria-pressed={large} onClick={() => setLarge(value => !value)}>
          Teks besar
        </Button>
      </div>
      <div className="min-w-0 leading-loose text-bc-text [overflow-wrap:anywhere]"
        style={{ fontSize: large ? "1.3125rem" : "1.0625rem" }}>
        {children}
      </div>
    </div>
  );
}
