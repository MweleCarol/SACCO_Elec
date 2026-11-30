"use client";

import { Suspense } from "react";
import { UsersPage } from "@/components/users/UsersPage";

// Suspense: the page reads ?search= from the address.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <UsersPage />
    </Suspense>
  );
}