"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyCommand({ command }: { command: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-muted px-3 py-2 text-xs">{command}</pre>
      <Button type="button" size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(command).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
        {done ? <Check /> : <Copy />} {done ? "Tersalin" : "Salin"}
      </Button>
    </div>
  );
}
