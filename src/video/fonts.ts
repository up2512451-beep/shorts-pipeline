import { loadFont } from '@remotion/fonts';
// Fonts ship inside the bundle so renders never depend on Google Fonts being reachable.
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2';
import inter800 from '@fontsource/inter/files/inter-latin-800-normal.woff2';
import plex400 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2';
import { loadFonts } from './theme';

export const loadAllFonts = () =>
  loadFonts([
    () => loadFont({ family: 'Inter', url: inter500, weight: '500' }),
    () => loadFont({ family: 'Inter', url: inter800, weight: '800' }),
    () => loadFont({ family: 'IBM Plex Mono', url: plex400, weight: '400' }),
  ]);
