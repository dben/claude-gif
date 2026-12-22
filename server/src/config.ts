export const RATINGS = ['g', 'pg', 'pg-13', 'r'] as const;
export type Rating = (typeof RATINGS)[number];

export interface Config {
  giphyApiKey: string;
  rating: Rating;
  allowedHosts: string[];
  port: number;
  waitForPick: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const giphyApiKey = env.GIPHY_API_KEY?.trim();
  if (!giphyApiKey) throw new Error('GIPHY_API_KEY is required');

  const rating = (env.GIPHY_RATING || 'pg-13') as Rating;
  if (!RATINGS.includes(rating)) throw new Error(`GIPHY_RATING must be one of: ${RATINGS.join(', ')}`);

  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a port number');

  const allowedHosts = (env.ALLOWED_HOSTS || 'localhost,127.0.0.1')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);

  const wait = env.WAIT_FOR_PICK || 'true';
  if (wait !== 'true' && wait !== 'false') throw new Error('WAIT_FOR_PICK must be true or false');

  return { giphyApiKey, rating, allowedHosts, port, waitForPick: wait === 'true' };
}
