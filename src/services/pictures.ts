import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { PixelRatio, Platform } from 'react-native';
import type Svg from 'react-native-svg';

export interface PictureSize {
  width: number;
  height: number;
}

/**
 * How wide a drawing has to be on the screen for a picture so many pixels wide. iOS photographs it at
 * the size it has, with as many pixels as the screen would give it: in any other size the picture
 * comes out cropped, or with an empty rest. The others draw it again in the size they are asked for.
 */
export const widthFor = (pixels: number): number => (Platform.OS === 'ios' ? pixels / PixelRatio.get() : pixels / 3);

/** A drawing on the screen, `widthFor` its pixels wide, as the contents of a PNG file in base64. Null when the platform would not do it. */
export function pngOf(svg: Svg, { width, height }: PictureSize): Promise<string | null> {
  const size = Platform.OS === 'ios' ? { width: widthFor(width), height: widthFor(height) } : { width, height };
  return new Promise((resolve) => {
    // A drawing that is already gone is never answered for.
    const timer = setTimeout(() => resolve(null), 6000);
    svg.toDataURL((data?: string) => {
      clearTimeout(timer);
      resolve(data ? data.replace(/\s+/g, '') : null);
    }, size);
  });
}

/** Opens the share sheet with the picture. False when there is no such thing here. */
export async function sharePng(png: string, name: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, `${name}.png`);
  if (file.exists) file.delete();
  file.create();
  file.write(png, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Tell somebody' });
  return true;
}
