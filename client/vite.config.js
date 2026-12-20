import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Enables Vite's React support for JSX and fast refresh during development.
export default defineConfig({
  plugins: [react()],
});
