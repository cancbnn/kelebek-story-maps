import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1];
const isUserSite = repoName?.endsWith(".github.io");

export default defineConfig({
  base: process.env.GITHUB_ACTIONS
    ? isUserSite || !repoName
      ? "/"
      : `/${repoName}/`
    : "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
