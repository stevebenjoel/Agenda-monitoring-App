// Share compression across related lazy routes without adding them to the initial bundle.
export default ({ mode }) => ({
  plugins: [{ name: "admin-entry", transformIndexHtml: { order: "pre", handler(html) { return mode === "admin" ? html.replace("/apps/web/src/main.tsx", "/apps/admin/src/main.tsx").replace(/<title>.*?<\/title>/, "<title>Agenda 2063 Monitor - Administration</title>") : html; } } }],
  build: {
    outDir: mode === "admin" ? "dist-admin" : "dist",
    cssCodeSplit: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: "icons", test: /[\\/]lucide-react[\\/]dist[\\/]esm[\\/]/ },
            {
              name: "participation",
              test: /[\\/](HostedImpact|HostedAwards)\.tsx$/,
            },
            {
              name: "indicator-tools",
              test: /[\\/](RegistrySelection|IndicatorField|IndicatorAtlas|Registry|registryClient)\.(tsx|ts)$/,
            },
            {
              name: "publications",
              test: /[\\/](Press|Publications|Dispatches|Hall)\.tsx$/,
            },
            { name: "account", test: /[\\/](Developer|Billing|Inbox)\.tsx$/ },
          ],
        },
      },
    },
  },
});
