import React, { createContext, useContext, type ReactNode } from 'react';
import { Text as NativeText, StyleSheet, useWindowDimensions, type TextProps } from 'react-native';
import { growthOf } from '../theme';

const Limit = createContext(Infinity);

/** Keeps the text inside from growing past `max`, where a screen or a button has no room to give. */
export function TextLimit({ max, children }: { max: number; children: ReactNode }) {
  return <Limit.Provider value={max}>{children}</Limit.Provider>;
}

/** How many times bigger a text of this size is drawn here, for places that have to be measured out. */
export function useGrowth(fontSize: number) {
  const limit = useContext(Limit);
  return Math.min(useWindowDimensions().fontScale, limit, growthOf(fontSize));
}

/** Text that follows the size set on the phone, as far as its place allows. */
export function Text({ maxFontSizeMultiplier, ...props }: TextProps) {
  const limit = useContext(Limit);
  const size = StyleSheet.flatten(props.style)?.fontSize;
  // Without a size of its own it is part of a longer text, and grows with that.
  return <NativeText {...props} maxFontSizeMultiplier={maxFontSizeMultiplier ?? (size === undefined ? undefined : Math.min(limit, growthOf(size)))} />;
}
