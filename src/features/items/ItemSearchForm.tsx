"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { itemSearchQuerySchema } from "@/lib/validation/item-search";

export function ItemSearchForm({ children }: { children: ReactNode }) {
  const [error, setError] = useState<string | null>(null);

  function validate(event: FormEvent<HTMLFormElement>) {
    const result = itemSearchQuerySchema.safeParse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    if (!result.success) {
      event.preventDefault();
      setError(result.error.issues[0].message);
    }
  }

  return (
    <form
      method="get"
      action="/items"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={validate}
    >
      {children}
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 lg:col-span-4">{error}</p>}
    </form>
  );
}
