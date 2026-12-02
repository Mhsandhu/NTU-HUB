import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import { PhasePreview } from "@/components/phase-preview";

export const metadata: Metadata = {
  title: "Lost & Found",
  description: "The NTU Hub Lost & Found module is coming in Phase 3.",
};

export default function LostAndFoundPage() {
  return (
    <PhasePreview
      phase="Phase 3"
      title="Lost & Found"
      description="A campus-wide way to help missing essentials find their way back to the right person."
      icon={MapPin}
      features={[
        {
          title: "Post a lost or found item",
          description: "Share the details students need to recognize an item.",
        },
        {
          title: "Browse campus finds",
          description: "Filter listings and spot something that belongs to you.",
        },
        {
          title: "Reconnect with care",
          description: "Keep hand-offs clear, simple, and student-friendly.",
        },
      ]}
    />
  );
}
