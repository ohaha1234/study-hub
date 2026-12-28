export default {
  devIndicators: false,
  serverExternalPackages: ["cheerio", "jszip"],
  outputFileTracingExcludes: {
    "/*": ["./uploads/**/*", "./.npm-cache/**/*", "./.tmp/**/*"],
  },
};
