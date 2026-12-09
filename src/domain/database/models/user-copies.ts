import { Schema, type Model } from 'mongoose';
import { scopedConnection, type WithId } from '../shared';

/**
 * A HammerTech worker's copy of the employee user in another service's
 * database (employee, analytics, opensearch_v2, rdat, fatigue). Every copy
 * shares the employee user's `_id`. Only the fields the sync check compares
 * are declared, and the shapes differ per service (rdat's `organization` is
 * a string, fatigue has no `name`/`contact`), so they're kept loose. Read
 * with a lean projection only.
 */
const userCopySchema = new Schema(
  {
    name: { first: String, last: String },
    fullName: String,
    employeeID: String,
    status: String,
    organization: Schema.Types.Mixed,
    contact: { email: [Schema.Types.Mixed], phone: [Schema.Types.Mixed] },
    profilePhoto: Schema.Types.Mixed,
  },
  { collection: 'users', timestamps: true, strict: true, minimize: false },
);

export type UserCopyDoc = WithId<Record<string, unknown>>;

/** The `users` collection in `dbName`, registered once per database. */
export function userCopyModel(dbName: string): Model<UserCopyDoc> {
  const connection = scopedConnection(dbName);
  return (
    connection.models.UserCopy ?? connection.model('UserCopy', userCopySchema)
  );
}
