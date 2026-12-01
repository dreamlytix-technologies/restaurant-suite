import type { ClientSession } from 'mongoose';
import { Counter } from '../models';

/** Atomically returns the next number of a sequence. Safe under any concurrency. */
export async function nextSequence(key: string, start: number, session?: ClientSession): Promise<number> {
  const doc = await Counter.findOneAndUpdate(
    { _id: key },
    [{ $set: { seq: { $add: [{ $ifNull: ['$seq', start - 1] }, 1] } } }],
    { upsert: true, new: true, session },
  ).lean();
  return doc!.seq;
}

export const nextOrderToken = (restaurantId: string, session?: ClientSession) =>
  nextSequence(`token:${restaurantId}`, 1001, session);

export const nextBillNumber = (restaurantId: string, session?: ClientSession) =>
  nextSequence(`bill:${restaurantId}`, 1, session);
