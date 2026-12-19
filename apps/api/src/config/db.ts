import mongoose from 'mongoose';
import { env, isProduction } from './env';

mongoose.set('strictQuery', 'throw');
// Production indexes are built by a deploy step, not by every starting instance.
mongoose.set('autoIndex', !isProduction);

export async function connectDb(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
}
