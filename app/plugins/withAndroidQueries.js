const { withAndroidManifest, createRunOncePlugin } = require('expo/config-plugins');

/**
 * Adds Android 11+ <queries> visibility for direct Phone Dialer (tel:) and WhatsApp (whatsapp: / https:).
 */
function withAndroidQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest) return cfg;

    manifest.queries = Array.isArray(manifest.queries) ? manifest.queries : [];
    let queryBlock = manifest.queries[0];
    if (!queryBlock || typeof queryBlock !== 'object') {
      queryBlock = {};
      manifest.queries[0] = queryBlock;
    }

    const intents = Array.isArray(queryBlock.intent) ? queryBlock.intent : [];
    const hasIntent = (action, scheme) =>
      intents.some(
        (item) =>
          item &&
          item.action &&
          item.action.some((a) => a.$ && a.$['android:name'] === action) &&
          (!scheme ||
            (item.data && item.data.some((d) => d.$ && d.$['android:scheme'] === scheme)))
      );

    if (!hasIntent('android.intent.action.VIEW', 'whatsapp')) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': 'whatsapp' } }],
      });
    }
    if (!hasIntent('android.intent.action.VIEW', 'https')) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': 'https' } }],
      });
    }
    if (!hasIntent('android.intent.action.DIAL', 'tel')) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.DIAL' } }],
        data: [{ $: { 'android:scheme': 'tel' } }],
      });
    }

    queryBlock.intent = intents;
    return cfg;
  });
}

module.exports = createRunOncePlugin(withAndroidQueries, 'hajri-with-android-queries', '1.0.0');
