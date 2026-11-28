const { withSettingsGradle } = require('expo/config-plugins');

module.exports = config => withSettingsGradle(config, configWithGradle => {
  const result = configWithGradle.modResults;
  result.contents = result.contents.replace(
    /^rootProject\.name\s*=.*$/m,
    "rootProject.name = 'physics-tutor'",
  );
  return configWithGradle;
});
