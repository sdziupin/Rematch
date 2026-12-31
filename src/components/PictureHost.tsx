import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type Svg from 'react-native-svg';
import { create } from 'zustand';
import { pngOf, sharePng, widthFor } from '../services/pictures';
import { posterHeight, POSTER_FILE } from './Poster';

/**
 * Pictures are taken of drawings that are on the screen. This is where one is put for a moment,
 * under everything else and see-through, while its picture is taken.
 */
interface Sitting {
  id: number;
  draw: (ref: React.Ref<Svg>, width: number) => React.ReactElement;
  done: (png: string | null) => void;
}

const useSitting = create<{ now: Sitting | null }>(() => ({ now: null }));
let sittings = 0;

function takePicture(draw: Sitting['draw']): Promise<string | null> {
  return new Promise((resolve) => {
    const id = ++sittings;
    // Whoever comes next takes the place of the one before.
    useSitting.getState().now?.done(null);
    const done = (png: string | null) => {
      if (useSitting.getState().now?.id === id) useSitting.setState({ now: null });
      resolve(png);
    };
    useSitting.setState({ now: { id, draw, done } });
  });
}

/** Draws a poster out of sight and opens the share sheet with it. False when there was no picture to share. */
export async function sharePoster(draw: Sitting['draw'], name: string): Promise<boolean> {
  const png = await takePicture(draw).catch(() => null);
  return !!png && sharePng(png, name);
}

export function PictureHost() {
  const sitting = useSitting((s) => s.now);
  const ref = useRef<Svg>(null);
  useEffect(() => {
    if (!sitting) return;
    // The second frame is the first one after everything has been laid out.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!ref.current) return sitting.done(null);
        pngOf(ref.current, POSTER_FILE).then(sitting.done, (error) => {
          console.warn('[rematch] no picture', error);
          sitting.done(null);
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [sitting]);
  if (!sitting) return null;
  const width = widthFor(POSTER_FILE.width);
  return (
    <View key={sitting.id} pointerEvents="none" collapsable={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={{ position: 'absolute', left: 0, top: 0, width, height: posterHeight(width), opacity: 0 }}>
      {sitting.draw(ref, width)}
    </View>
  );
}
