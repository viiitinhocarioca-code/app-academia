import { notFound } from "next/navigation";
import { MobileSimulatorClient } from "@/components/dev/MobileSimulatorClient";

export default function DevMobileSimulatorPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <MobileSimulatorClient lanIp="192.168.0.181" />;
}
