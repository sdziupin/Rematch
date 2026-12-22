// Adds a build phase that puts the dSYMs of React Native's prebuilt frameworks into iOS archives,
// so App Store Connect can symbolicate crashes inside them. See scripts/ios-dsyms.sh.
const { withXcodeProject } = require('expo/config-plugins');

const PHASE = 'Add prebuilt framework dSYMs';

function withPrebuiltDsyms(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const phases = project.hash.project.objects.PBXShellScriptBuildPhase ?? {};
    // Prebuild without --clean runs on an existing project: don't add the phase twice.
    if (Object.values(phases).some((phase) => phase.name === `"${PHASE}"`)) return config;
    const { buildPhase } = project.addBuildPhase([], 'PBXShellScriptBuildPhase', PHASE, project.getFirstTarget().uuid, {
      shellPath: '/bin/bash',
      shellScript: '"$SRCROOT/../scripts/ios-dsyms.sh"',
    });
    // It has no outputs to track, so say it runs every time (it exits at once unless archiving).
    buildPhase.alwaysOutOfDate = 1;
    return config;
  });
}

module.exports = withPrebuiltDsyms;
