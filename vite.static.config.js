import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Static rendering for Node (src/static.jsx): the component is bundled in; React, React DOM and the optional PNG
// renderer stay external. Runs after the component build and keeps its files.
export default defineConfig({
    plugins: [react()],
    build: {
        emptyOutDir: false,
        ssr: true,
        lib: { entry: "src/static.jsx", formats: ["es", "cjs"], fileName: (f) => (f === "es" ? "static.js" : "static.cjs") },
        rollupOptions: { external: ["react", "react-dom", "react-dom/server", "react/jsx-runtime", "@resvg/resvg-js"], output: { exports: "named" } },
    },
});
