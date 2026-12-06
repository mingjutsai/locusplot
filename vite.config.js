import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Library build: one ES module and one CommonJS file; React stays external.
export default defineConfig({
    plugins: [react()],
    build: {
        lib: { entry: "src/index.js", name: "LocusPlot", formats: ["es", "cjs"], fileName: (f) => (f === "es" ? "locusplot.js" : "locusplot.cjs") },
        rollupOptions: { external: ["react", "react-dom", "react/jsx-runtime"] },
    },
    test: { environment: "node", include: ["test/*.test.js"] },   // test/browser needs Playwright and a running demo
});
