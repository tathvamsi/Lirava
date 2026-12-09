"use client";

import { LazyMotion, domAnimation } from "framer-motion";

/** Loads only the animation features the app screens use (about half the size of the full library). The marketing pages use the full one. */
export default function MotionScope({ children }: { children: React.ReactNode }) {
  return <LazyMotion features={domAnimation}>{children}</LazyMotion>;
}
