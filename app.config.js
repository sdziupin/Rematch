// app.json holds the static config. This adds the iOS build number in CI (the same
// `run.attempt` value the workflow writes to the app's Info.plist), because expo-widgets
// copies `ios.buildNumber` into the widget extension's CURRENT_PROJECT_VERSION. Without it
// the extension ships as build 1 and App Store Connect reports a mismatch (ITMS-90473).
module.exports = ({ config }) => {
  const { GITHUB_RUN_NUMBER: run, GITHUB_RUN_ATTEMPT: attempt } = process.env;
  if (!run) return config;
  return { ...config, ios: { ...config.ios, buildNumber: `${run}.${attempt ?? 1}` } };
};
