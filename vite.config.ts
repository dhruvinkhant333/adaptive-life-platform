import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'node', setupFiles: ['./src/tests/setup.ts'], include: ['src/**/*.test.ts'] },
});
