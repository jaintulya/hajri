const {
  AndroidConfig,
  createRunOncePlugin,
  withPlugins,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const pkg = require('@react-native-firebase/app/package.json');

const GMS_CLASSPATH = 'com.google.gms:google-services';
const GMS_VERSION =
  (pkg.sdkVersions && pkg.sdkVersions.android && pkg.sdkVersions.android.gmsGoogleServicesGradle) ||
  '4.5.0';

function withFirebaseGmsGradleVersion(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy' || !cfg.android || !cfg.android.googleServicesFile) {
      return cfg;
    }
    const contents = cfg.modResults.contents;
    if (contents.includes(GMS_CLASSPATH)) {
      cfg.modResults.contents = contents.replace(
        /(['"])com\.google\.gms:google-services:[^'"]+\1/,
        `$1${GMS_CLASSPATH}:${GMS_VERSION}$1`
      );
      return cfg;
    }
    cfg.modResults.contents = contents.replace(
      /dependencies\s?\{/,
      `dependencies {\n        classpath '${GMS_CLASSPATH}:${GMS_VERSION}'`
    );
    return cfg;
  });
}

/**
 * Configures Firebase Android Gradle + google-services.json safely when iOS
 * GoogleService-Info.plist is not present yet. Once ios.googleServicesFile
 * exists, automatically delegates to @react-native-firebase/app & auth plugins.
 */
function withAndroidFirebase(config) {
  if (config.ios && config.ios.googleServicesFile) {
    const rnfbAppPlugin = require('@react-native-firebase/app/app.plugin');
    const rnfbAuthPlugin = require('@react-native-firebase/auth/app.plugin');
    return withPlugins(config, [rnfbAppPlugin, rnfbAuthPlugin, withFirebaseGmsGradleVersion]);
  }

  return withPlugins(config, [
    AndroidConfig.GoogleServices.withClassPath,
    AndroidConfig.GoogleServices.withApplyPlugin,
    AndroidConfig.GoogleServices.withGoogleServicesFile,
    withFirebaseGmsGradleVersion,
  ]);
}

module.exports = createRunOncePlugin(
  withAndroidFirebase,
  'hajri-with-android-firebase',
  pkg.version
);
