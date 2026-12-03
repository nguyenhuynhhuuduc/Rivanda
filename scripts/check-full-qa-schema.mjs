import mysql from 'mysql2/promise';

export const REQUIRED_TABLES = [
  'home_settings', 'home_sections', 'users', 'user_identities', 'login_attempts',
  'trips', 'photos', 'status_updates', 'photo_likes', 'saved_photos', 'comments',
  'posts', 'tags', 'post_tags', 'documents', 'waitlist', 'albums', 'album_photos',
  'photo_tags', 'collections', 'collection_photos', 'follows', 'reports',
  'notifications', 'activity_logs', 'password_reset_tokens', 'bookmarks',
  'cyber_ip_allocator', 'cyber_virtual_ips',
  'blog_foundation_state', 'blog_topics', 'blog_post_details', 'blog_review_events', 'content_rate_buckets',
  'community_schema_state', 'community_rate_buckets', 'community_topics', 'community_posts',
  'community_media', 'community_upload_batches', 'community_storage_files', 'community_post_tags',
  'community_likes', 'community_saves', 'community_comments', 'community_comment_events',
  'community_reports', 'community_review_events', 'journey_places', 'journey_trip_places',
  'journey_photo_places', 'discovery_notification_schema_state', 'profile_schema_state',
  'conversations', 'conversation_members', 'messages', 'message_attachments',
  'auth_registration_sessions', 'auth_rate_limit_buckets', 'auth_oauth_flows',
  'auth_persistence_schema_state', 'auth_session_registry', 'auth_reauth_grants',
  'auth_session_security_schema_state', 'schema_migrations',
];

const REQUIRED_MARKERS = [
  ['blog_foundation_state', 6, null],
  ['community_schema_state', 7, 3],
  ['discovery_notification_schema_state', 9, 1],
  ['profile_schema_state', 10, 1],
  ['auth_persistence_schema_state', 12, 2],
  ['auth_session_security_schema_state', 13, 1],
];

function fail(code, details = {}) {
  const error = new Error(code);
  error.code = code;
  error.details = details;
  throw error;
}

export async function checkFullQaSchema(env = process.env) {
  if (!['127.0.0.1', 'localhost', '::1'].includes(env.DB_HOST)) fail('FULL_QA_HOST_REJECTED');
  if (Number(env.DB_PORT) !== 3338) fail('FULL_QA_PORT_REJECTED');
  if (!/^full_qa_theliems_[a-z0-9_-]+$/i.test(env.DB_NAME || '')) fail('FULL_QA_DATABASE_REJECTED');

  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectTimeout: 10000,
  });
  try {
    const [[identity]] = await connection.query('SELECT @@port AS port, DATABASE() AS database_name');
    if (Number(identity?.port) !== 3338 || identity?.database_name !== env.DB_NAME) fail('FULL_QA_IDENTITY_REJECTED');

    const [tableRows] = await connection.query(
      'SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE()',
    );
    const actualTables = new Set(tableRows.map((row) => row.TABLE_NAME));
    const missingTables = REQUIRED_TABLES.filter((table) => !actualTables.has(table));
    if (missingTables.length) fail('FULL_QA_TABLES_MISSING', { missingTables });

    const markerProblems = [];
    for (const [table, version, revision] of REQUIRED_MARKERS) {
      const markerColumns = revision === null ? 'migration_version' : 'migration_version, application_revision';
      const [rows] = await connection.query(
        `SELECT ${markerColumns} FROM \`${table}\` WHERE singleton_id = 1`,
      );
      const row = rows[0];
      if (!row || Number(row.migration_version) !== version || (revision !== null && Number(row.application_revision) !== revision)) {
        markerProblems.push(table);
      }
    }
    if (markerProblems.length) fail('FULL_QA_MARKERS_INCOMPLETE', { markerProblems });

    const [[fk]] = await connection.query(
      'SELECT COUNT(*) AS count FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()',
    );
    const [[uniqueEmail]] = await connection.query(
      "SELECT COUNT(*) AS count FROM information_schema.statistics WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'uq_users_email' AND NON_UNIQUE = 0",
    );
    if (Number(fk.count) < 72 || Number(uniqueEmail.count) !== 1) fail('FULL_QA_CONSTRAINTS_INCOMPLETE');

    return { tableCount: actualTables.size, foreignKeyCount: Number(fk.count), uniqueEmail: true };
  } finally {
    await connection.end();
  }
}

if (process.argv[1]?.endsWith('check-full-qa-schema.mjs')) {
  checkFullQaSchema()
    .then((result) => console.log(`FULL_QA_SCHEMA=PASS TABLES=${result.tableCount} FKS=${result.foreignKeyCount}`))
    .catch((error) => {
      console.error(`FULL_QA_SCHEMA=FAIL CODE=${error.code || 'UNKNOWN'}`);
      process.exitCode = 1;
    });
}
