import type { AccentId, Palette } from '../theme/colors';
import { mixHex } from '../theme/colors';
import type { HatId } from '../content/hats';
import type { Tone } from './figure';
import { HAT_LOOKS } from './hats';

/**
 * The hero wears the athlete's accent colour. Each look is picked by hand so suit, gloves and
 * cape stay apart; the ink contour keeps every look readable on dark and light grounds.
 */
interface Look {
  suit: string;
  suitShade: string;
  trim: string;
  trimShade: string;
  cape: string;
  capeShade: string;
}

const WHITE = { trim: '#F7F5EE', trimShade: '#BBB9B6' };
const CORAL = { cape: '#FF6B4A', capeShade: '#C6432C' };

const LOOKS: Record<AccentId, Look> = {
  volt: { suit: '#DFF255', suitShade: '#AEC43A', ...WHITE, ...CORAL },
  mint: { suit: '#63EBAB', suitShade: '#37B47C', ...WHITE, ...CORAL },
  aqua: { suit: '#61DDF0', suitShade: '#32A5BC', ...WHITE, cape: '#FF8B3D', capeShade: '#C85F1C' },
  orchid: { suit: '#C9A4FF', suitShade: '#9470D6', ...WHITE, cape: '#FFC04A', capeShade: '#CC8E1F' },
  flamingo: { suit: '#FF8FCA', suitShade: '#D15F9C', ...WHITE, cape: '#6C73FF', capeShade: '#474CC9' },
  mono: { suit: '#F4F3EE', suitShade: '#BCBCC4', trim: '#8C909E', trimShade: '#636774', cape: '#E5484D', capeShade: '#AC2E35' },
};

const SKIN = { skin: '#F9D5B4', skinShade: '#DFA67E', white: '#FFFFFF' };
const GEAR = {
  gear: '#A2A8B6', gearShade: '#717786', gearLight: '#DDE1E9',
  iron: '#616879', ironShade: '#454B59', ironLight: '#929AAC',
  wood: '#D69C62', woodShade: '#A87140', woodLight: '#EFC28C',
  mat: '#5A628A', matShade: '#40476A',
  sweat: '#9FDCFF',
};

export function costumeTones(accent: AccentId, p: Palette, hat: HatId | null = null): Record<Tone, string> {
  const look = LOOKS[accent] ?? LOOKS.volt;
  const light = p.scheme === 'light';
  return {
    ...SKIN,
    ...GEAR,
    ...look,
    ...HAT_LOOKS[hat ?? 'headband'],
    suitLine: mixHex(look.suitShade, '#1A1A22', 0.18),
    sole: mixHex(look.trimShade, '#1A1A22', 0.62),
    ink: '#141218',
    belt: '#2B2B34',
    buckle: '#F7F5EE',
    wall: mixHex(p.surfaceRaised, p.textMuted, light ? 0.3 : 0.38),
    wallShade: mixHex(p.surfaceRaised, p.textMuted, light ? 0.55 : 0.62),
    stage: mixHex(p.surfaceRaised, p.textMuted, light ? 0.16 : 0.2),
    shadow: mixHex(p.surfaceRaised, '#000000', light ? 0.26 : 0.62),
    fx: light ? '#8A8A93' : '#FFFFFF',
    fxHot: '#FFD84A',
  };
}
