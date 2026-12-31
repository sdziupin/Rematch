import type Svg from 'react-native-svg';
import type { PictureSize } from './pictures';

export const widthFor = (pixels: number): number => pixels / 3;

const base64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** The page's own typefaces that a drawing uses, written out: a picture of a drawing cannot see the page around it. */
async function typefacesFor(drawing: string): Promise<string> {
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((r): r is CSSFontFaceRule => r instanceof CSSFontFaceRule);
    } catch {
      return [];
    }
  });
  const out = await Promise.all(
    rules.map(async (rule) => {
      const family = rule.style.getPropertyValue('font-family').replace(/["']/g, '');
      const src = /url\(["']?([^"')]+)/.exec(rule.style.getPropertyValue('src'))?.[1];
      if (!src || !drawing.includes(family)) return '';
      return `@font-face{font-family:"${family}";src:url(${await base64(await (await fetch(src)).blob())})}`;
    }),
  );
  return out.join('');
}

/** Null when there is nothing to draw, or when a typeface takes longer to come than anybody waits for a picture. */
export function pngOf(svg: Svg, size: PictureSize): Promise<string | null> {
  return Promise.race([draw(svg, size), new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000))]);
}

async function draw(svg: Svg, { width, height }: PictureSize): Promise<string | null> {
  const node = (svg as unknown as { elementRef: { current: SVGSVGElement | null } }).elementRef.current;
  if (!node) return null;
  const copy = node.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await typefacesFor(new XMLSerializer().serializeToString(copy));
  copy.prepend(style);
  const image = new Image();
  image.src = await base64(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/png').split(',')[1] ?? null;
}

/** The browser's share sheet where it takes files, a download everywhere else. */
export async function sharePng(png: string, name: string): Promise<boolean> {
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  const file = new File([bytes], `${name}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      // Closing the sheet is an answer. Anything else (the tap was too long ago) still gets its file.
      if ((error as Error).name === 'AbortError') return true;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
