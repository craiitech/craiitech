'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';

export function AppMotionProvider({
  children,
  forceReducedMotion = false,
}: {
  children: React.ReactNode;
  forceReducedMotion?: boolean;
}) {
  return <MotionConfig reducedMotion={forceReducedMotion ? 'always' : 'user'}>{children}</MotionConfig>;
}
