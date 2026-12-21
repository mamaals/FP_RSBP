"use client";

import { motion, MotionConfig, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { reveal } from "../lib/transitions";

export default function Template({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return <MotionConfig reducedMotion="user">
    <motion.div className="route-frame" initial={reduced ? false : { opacity: .72 }} animate={{ opacity: 1 }}
      transition={reduced ? { duration: 0 } : reveal}>{children}</motion.div>
  </MotionConfig>;
}
