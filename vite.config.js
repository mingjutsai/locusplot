import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Library build of the component: one ES module and one CommonJS file, so that a site can also vendor a single file.
// React stays external. Static rendering for Node is built separately (vite.static.config.js) into the same dist/.
export default defineConfig({
    plugins: [react()],
    build: {
        lib: { entry: "src/index.js", name: "LocusPlot", formats: ["es", "cjs"], fileName: (f) => (f === "es" ? "locusplot.js" : "locusplot.cjs") },
        rollupOptions: { external: ["react", "react-dom", "react/jsx-runtime"], output: { exports: "named" } },
    },
    test: { environment: "node", include: ["test/*.test.js", "test/*.test.jsx"] },   // test/browser needs Playwright and a running demo
});
