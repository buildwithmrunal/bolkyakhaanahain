"use client";

import React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { TableOrderingExperience } from "@/components/TableOrderingExperience";

function TableRouteContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tableNumber = (params?.tableNumber as string) || "T-01";
  const timestamp = searchParams?.get("t") || "";
  const signature = searchParams?.get("sig") || "";

  return (
    <div className="min-h-[100dvh] w-full bg-black text-white flex justify-center">
      <div className="w-full max-w-md min-h-[100dvh]">
        <TableOrderingExperience
          tableNumber={tableNumber}
          timestamp={timestamp}
          signature={signature}
          contained={false}
        />
      </div>
    </div>
  );
}

export default function TableOrderingPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-[100dvh] bg-black flex items-center justify-center text-white">
          <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mr-3" />
          <span className="text-xs text-neutral-400">Connecting to dining table...</span>
        </div>
      }
    >
      <TableRouteContent />
    </React.Suspense>
  );
}
