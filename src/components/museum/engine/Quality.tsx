"use client";

import { useState } from "react";
import { PerformanceMonitor } from "@react-three/drei";

const STEPS = [1.5, 1.25, 1, 0.8];

// kept for the visit, so the next room does not have to find out again
let remembered = 0;

/** Upper limit of rendered pixels per point; lowered on machines that struggle. */
export function useResolution() {
  const [step, setStep] = useState(remembered);
  const decline = () => {
    remembered = Math.min(STEPS.length - 1, remembered + 1);
    setStep(remembered);
  };
  return { resolution: STEPS[step], decline };
}

/** Asks for fewer pixels while the frame rate stays clearly below 60. */
export function QualityGuard({ onDecline }: { onDecline: () => void }) {
  return <PerformanceMonitor bounds={() => [54, 60]} onDecline={onDecline} />;
}
