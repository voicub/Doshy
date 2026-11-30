// Preloaded by docker-entrypoint.sh in the Home Assistant add-on: `node --import ./scripts/ingress-start.mjs server.js`. Starts the ingress front server in the
// process of the Doshy server (no second process to supervise); the server itself is scripts/ingress-server.mjs.
import { startIngress } from './ingress-server.mjs';

startIngress();
