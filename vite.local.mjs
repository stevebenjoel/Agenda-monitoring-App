import { start, middleware } from "./research/local.mjs";
const options = {
  host: "127.0.0.1",
  port: 5173,
  strictPort: true,
  cors: false,
};
function configure(server) {
  const worker = start();
  server.middlewares.use(middleware(worker.store, 5173));
  server.httpServer.once("close", worker.close);
}
export default {
  server: {
    ...options,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.local/**",
        "**/*.sqlite*",
      ],
    },
  },
  preview: options,
  plugins: [
    {
      name: "local-only",
      configureServer: configure,
      configurePreviewServer: configure,
    },
  ],
};
