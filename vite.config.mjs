// Share compression across related lazy routes without adding them to the initial bundle.
export default {
  build: {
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
};
