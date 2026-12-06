// Updates turned off by IT (src-tauri/src/policy.rs), here by its
// environment variable; and a project saved by a newer Magnolia, so the
// read-only notice, which usually offers Check for Updates, is shown too.
export default function prepare(project, { qdpxTool }) {
  qdpxTool('put', project, 'magnolia-format.json', JSON.stringify({ format: 999, savedBy: 'Magnolia 9.0.0' }))
  return { env: { MAGNOLIA_DISABLE_UPDATES: '1' } }
}
