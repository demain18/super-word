/** 최근 작업에 남기는 문서 수 */
export const MAX_PROJECTS = 99;

/** $1 게스트, $2 남길 수. 최근 문서 $2건 밖에 있고 한 번도 받지 않은 문서를 버전까지 모두 지운다 */
export const PRUNE_SQL = `
  WITH ranked AS (
    SELECT session_id, row_number() OVER (ORDER BY max(created_at) DESC, session_id) AS n
      FROM reports WHERE guest_id = $1 GROUP BY session_id
  )
  DELETE FROM reports r USING ranked k
   WHERE r.guest_id = $1 AND r.session_id = k.session_id AND k.n > $2
     AND NOT EXISTS (
       SELECT 1 FROM downloads d JOIN reports x ON x.id = d.report_id
        WHERE x.guest_id = $1 AND x.session_id = r.session_id
     )
  RETURNING r.storage_path, (r.ai_content->>'engine') IS DISTINCT FROM '1' AS has_file`;
