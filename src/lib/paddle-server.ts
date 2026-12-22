import { Environment, LogLevel, Paddle } from '@paddle/paddle-node-sdk';

let cached: Paddle | null = null;

export function getPaddle(): Paddle {
  if (cached) return cached;
  const apiKey = process.env.PADDLE_API_KEY;
  if (!apiKey) throw new Error('PADDLE_API_KEY is not set');
  cached = new Paddle(apiKey, {
    environment:
      process.env.NEXT_PUBLIC_PADDLE_ENV === 'production' ? Environment.production : Environment.sandbox,
    logLevel: LogLevel.error,
  });
  return cached;
}
