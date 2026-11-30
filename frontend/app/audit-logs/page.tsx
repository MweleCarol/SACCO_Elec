"use client";

import { Suspense } from "react";
import { AuditLogPage } from "@/components/auditor/AuditLogPage";

// Suspense: the page reads its starting filters from the address.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <AuditLogPage />
    </Suspense>
  );
}
