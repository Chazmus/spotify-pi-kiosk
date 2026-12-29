import { createApp } from "./app.js";
import { config } from "./config.js";
import { EventBus } from "./eventBus.js";
import { GuestQueueManager } from "./guestQueue.js";
import { SpotifyClient } from "./spotifyClient.js";
import { TokenStore } from "./tokenStore.js";

const events = new EventBus();
const tokenStore = new TokenStore(config.tokenStorePath);
const spotify = new SpotifyClient({ config: config.spotify, tokenStore });
const guestQueue = new GuestQueueManager({
  maxRequests: config.guest.rateLimitMax,
  windowMs: config.guest.rateLimitWindowMs
});

const app = createApp({ config, spotify, tokenStore, guestQueue, events });

app.listen(config.port, config.host, () => {
  console.log(`Kitchen Jukebox listening on http://${config.host}:${config.port}`);
});
