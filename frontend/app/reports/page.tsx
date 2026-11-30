"use client";

import { Suspense } from "react";
import { ReportsPage } from "@/components/reports/ReportsPage";

// Suspense: the page reads the chosen election from the address.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ReportsPage />
    </Suspense>
  );
}
