"use client";

import { motion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { reveal } from "../lib/transitions";

export default function Template({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">
    <motion.div initial={{ opacity: .72 }} animate={{ opacity: 1 }} transition={reveal}>{children}</motion.div>
  </MotionConfig>;
}
