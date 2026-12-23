import { Suspense } from "react";
import { ForcaStudent } from "@/components/forca/ForcaStudent";

export default function ForcaPage() {
  return (
    <Suspense>
      <ForcaStudent />
    </Suspense>
  );
}
