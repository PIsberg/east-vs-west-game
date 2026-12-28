import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(() => {
  return {
    // Capacitor serves the bundle from the filesystem root, so the GitHub Pages
    // subpath would 404 every asset. Build the app shell with BUILD_TARGET=capacitor.
    base: process.env.BUILD_TARGET === 'capacitor' ? './' : '/east-vs-west-game/',
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        treeshake: {
          // Ambient occlusion we never switch on. The post-processing wrappers
          // import it for their own N8AO component, and since it does not
          // declare itself free of side effects, all of it would ship (44 kB).
          moduleSideEffects: [{ test: /[\\/]node_modules[\\/]n8ao[\\/]/, sideEffects: false }],
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      }
    }
  };
});
