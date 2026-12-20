"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Decision({id}:{id:string}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function decide(action: "PUBLISH" | "REJECT") {
    setBusy(true);
    try {
      const response = await fetch("/api/programs", {
        method: "PATCH", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({programId:id,action}),
      });
      if (!response.ok) throw Error((await response.json()).error);
      setMessage(action==="PUBLISH"?"Publicado.":"Recusado.");
      router.refresh();
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Falha de comunicação.");
      setBusy(false);
    }
  }
  return <fieldset disabled={busy} className="flex flex-wrap gap-3">
    <button className="rounded-lg bg-[#CDFA48] px-3 py-2 text-black" onClick={()=>decide("PUBLISH")}>Aprovar e publicar globalmente</button>
    <button onClick={()=>decide("REJECT")}>Recusar envio</button>
    <p role="status">{message}</p>
  </fieldset>;
}