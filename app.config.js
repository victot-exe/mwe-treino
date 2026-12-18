module.exports = ({ config }) => {
  const packageJson = require("./package.json");
  const plugins = [...(config.plugins || [])];

  const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "").trim();
  if (webClientId) {
    const clientPrefix = webClientId.replace(/\.apps\.googleusercontent\.com$/i, "");
    plugins.push([
      "@react-native-google-signin/google-signin",
      {
        iosUrlScheme: `com.googleusercontent.apps.${clientPrefix}`,
      },
    ]);
  }

  return {
    ...config,
    version: packageJson.version,
    plugins,
  };
};
