"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { goToDemoStep } from "./DemoBar";

export function DemoStart() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        size="lg"
        fullWidth
        loading={busy}
        onClick={async () => {
          setBusy(true);
          const failure = await goToDemoStep("aluna", true);
          if (failure) {
            setError(failure);
            setBusy(false);
          }
        }}
      >
        Começar
      </Button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
