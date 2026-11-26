import type { Request, Response } from 'express';
import { createApiApp } from '../server/createApp.js';

let appPromise: ReturnType<typeof createApiApp> | null = null;

export default async function handler(req: Request, res: Response): Promise<void> {
  if (!appPromise) {
    appPromise = createApiApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  const { app } = await appPromise;

  await new Promise<void>((resolve, reject) => {
    const onFinish = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      resolve();
    };
    const onError = (err: unknown) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      res.off('finish', onFinish);
      res.off('close', onClose);
      res.off('error', onError);
    };

    res.once('finish', onFinish);
    res.once('close', onClose);
    res.once('error', onError);

    app(req, res, (err?: unknown) => {
      if (err) {
        onError(err);
      } else if (!res.writableEnded) {
        cleanup();
        res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
        resolve();
      }
    });
  });
}
