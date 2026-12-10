"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, stagger, useReducedMotion, useScroll, useTransform } from "motion/react";
import type { Variants } from "motion/react";
import { reveal, spring } from "../lib/transitions";
import { Icon } from "./icon";
import { SiteNav } from "./site";

const entrance: Variants = { show: { transition: { delayChildren: stagger(.075, { startDelay: .04 }) } } };
const layer: Variants = {
  start: { opacity: .84, y: 11 },
  show: { opacity: 1, y: 0, transition: { ...reveal, duration: .48 } },
};

function Atmosphere({ eager = false }: { eager?: boolean }) {
  return <picture>
    <source media="(max-width: 720px)" srcSet="/illustrations/atmosphere-small.webp" />
    {/* Native picture keeps the photographic crops under one responsive asset. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/illustrations/atmosphere.webp" alt="" width={1536} height={1024}
      fetchPriority={eager ? "high" : undefined} />
  </picture>;
}

export function SkyHero() {
  const hero = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const sky = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const foreground = useTransform(scrollYProgress, [0, 1], [0, 20]);

  return <div className="landing-mat">
    <section className="landing-sky" ref={hero} aria-labelledby="hero-title">
      <div className="sky-media" aria-hidden="true">
        <motion.div className="sky-scene" style={{ y: reduced ? 0 : sky }}><Atmosphere eager /></motion.div>
        <motion.div className="sky-scene sky-foreground" style={{ y: reduced ? 0 : foreground }}><Atmosphere /></motion.div>
      </div>
      <SiteNav page="home" />
      <motion.div className="landing-copy" variants={entrance} initial={reduced ? false : "start"} animate="show">
        <motion.h1 id="hero-title" variants={layer}>
          <span>Follow your curiosity.</span>
          <em>Discover what connects.</em>
        </motion.h1>
        <motion.p variants={layer}>Explore the knowledge behind the things you dream of building.</motion.p>
        <motion.div className="landing-actions" variants={layer}>
          <motion.div whileTap={reduced ? undefined : { scale: .97 }} whileHover={reduced ? undefined : { y: -2 }} transition={spring}>
            <Link className="landing-primary" href="/explore?by=role">Start exploring <Icon name="arrow" size={19} /></Link>
          </motion.div>
          <a className="landing-secondary" href="#example">See how it works</a>
        </motion.div>
      </motion.div>
    </section>
  </div>;
}
