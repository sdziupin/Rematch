import * as SplashScreen from 'expo-splash-screen';

let gone = false;

/** Keeps the launch picture up until there is something to look at. Has to come before the first render. */
export function holdSplash() {
  void SplashScreen.preventAutoHideAsync().catch(() => undefined);
}

/** The first screen has something to show. */
export function dropSplash() {
  if (gone) return;
  gone = true;
  SplashScreen.setOptions({ fade: true, duration: 220 });
  SplashScreen.hide();
}
