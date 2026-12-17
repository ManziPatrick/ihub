import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const FALLBACK_URI =
  'mongodb://bootskills:bootskills@169.58.74.138:27017/bootskillsdb?authSource=admin&directConnection=true';

const MAX_ATTEMPTS = Math.max(1, Number(process.env.DB_CONNECT_ATTEMPTS) || 12);
const RETRY_DELAY_MS = Math.max(500, Number(process.env.DB_CONNECT_RETRY_MS) || 5000);

/** Host and database only, so logs never contain the username or password. */
function describeTarget(uri: string): string {
  try {
    const u = new URL(uri);
    return `${u.host}${u.pathname || '/'} (user: ${decodeURIComponent(u.username) || 'none'})`;
  } catch {
    return 'unparseable MONGO_URI (check special characters in the password: @ must be %40)';
  }
}

function hintFor(message: string): string {
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(message)) {
    return 'Host name does not resolve. An internal Dokploy DB name only works when the backend runs in the same project/network.';
  }
  if (/ECONNREFUSED|ETIMEDOUT|timed out|Server selection/i.test(message)) {
    return 'Cannot reach the database port. Check that the DB container is running and the host/port are right.';
  }
  if (/auth|credential|SCRAM/i.test(message)) {
    return 'Authentication failed. Check the user, password (URL-encode special characters) and ?authSource=.';
  }
  return '';
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const connectDB = async () => {
  const uri = process.env.MONGO_URI || FALLBACK_URI;
  if (!process.env.MONGO_URI) {
    console.warn('⚠️  MONGO_URI is not set; using the built-in fallback URI.');
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      console.log(`📡 Connecting to MongoDB at ${describeTarget(uri)} (attempt ${attempt}/${MAX_ATTEMPTS})...`);
      const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
      console.log(`✅ MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
      return;
    } catch (error) {
      const message = (error as Error).message;
      console.error(`❌ MongoDB connection failed: ${message}`);
      const hint = hintFor(message);
      if (hint) console.error(`   Hint: ${hint}`);
      if (attempt === MAX_ATTEMPTS) {
        console.error('Giving up after the last attempt; exiting.');
        process.exit(1);
      }
      await sleep(RETRY_DELAY_MS);
    }
  }
};

export default connectDB;
