// Entry point on Vercel. It looks for a file that imports fastify, and runs the server that `npm run build` made.
import 'fastify';
import './dist/server.js';
