import { Schema, type Model } from 'mongoose';
import { scopedConnection, type WithId } from '../shared';

/**
 * An ACL group's copy of the core group in another service's database
 * (employee, analytics, opensearch_v2, rdat, fatigue). Every copy shares the
 * core group's `_id`. The field sets differ per service (analytics/fatigue
 * omit `kind`/`include`, rdat stores `organization` as a string), so the
 * schema is kept loose. Read with a lean projection only.
 */
const groupCopySchema = new Schema(
  {
    name: String,
    kind: String,
    include: String,
    organization: Schema.Types.Mixed,
    key: String,
    description: String,
  },
  { collection: 'groups', timestamps: true, strict: true, minimize: false },
);

export type GroupCopyDoc = WithId<Record<string, unknown>>;

/** The `groups` collection in `dbName`, registered once per database. */
export function groupCopyModel(dbName: string): Model<GroupCopyDoc> {
  const connection = scopedConnection(dbName);
  return (
    connection.models.GroupCopy ??
    connection.model('GroupCopy', groupCopySchema)
  );
}
