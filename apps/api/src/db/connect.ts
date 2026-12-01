import mongoose from 'mongoose';
import { logger } from '../utils/logger';

mongoose.set('strictQuery', true);

export async function connectDb(uri: string, dbName?: string) {
  await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 15_000,
    maxPoolSize: 20,
  });
  logger.info({ db: mongoose.connection.name }, 'MongoDB connected');
  // Unique indexes back the double-booking and token guarantees, so build them before serving traffic.
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
