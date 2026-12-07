import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { attachGameServer } from './server/game-server.ts';
import { attachSpudServer } from './server/spud-server.ts';

// Runs the online game server inside `npm run dev` / `npm run preview`, so one command serves everything.
const gameServer = (): Plugin => ({
  name: 'diva-wars-game-server',
  configureServer(server) {
    if (server.httpServer) {
      attachGameServer(server.httpServer as never);
      attachSpudServer(server.httpServer as never);
    }
  },
  configurePreviewServer(server) {
    attachGameServer(server.httpServer as never);
    attachSpudServer(server.httpServer as never);
  },
});

export default defineConfig({
  plugins: [react(), gameServer()],
  base: './',
  server: { host: true },
  test: { include: ['tests/**/*.test.ts'] },
} as never);
