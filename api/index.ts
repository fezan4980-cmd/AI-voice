import { createApiApp } from '../src/server/createApiApp';

// Disable Vercel's default body parser so Express JSON and Multer multipart streams run natively.
export const config = {
  api: {
    bodyParser: false,
  },
  maxDuration: 60,
};

const app = createApiApp();

export default app;
