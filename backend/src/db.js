export function buildDb(d1) {
  function toD1Query(sql, params = []) {
    const orderedParams = [];
    const d1sql = sql.replace(/\$(\d+)/g, (_, indexText) => {
      const index = Number.parseInt(indexText, 10) - 1;
      orderedParams.push(params[index]);
      return "?";
    });
    return { d1sql, orderedParams: orderedParams.length > 0 ? orderedParams : params };
  }

  function prepare(sql, params) {
    const { d1sql, orderedParams } = toD1Query(sql, params);
    return d1.prepare(d1sql).bind(...orderedParams);
  }

  function toResult(result) {
    const rowCount =
      result.results?.length > 0
        ? result.results.length
        : (result.meta?.changes ?? 0);
    return { rows: result.results ?? [], rowCount };
  }

  const pool = {
    async query(sql, params = []) {
      return toResult(await prepare(sql, params).all());
    },
    // One transaction: every { sql, params } statement takes effect, or none does.
    async batch(statements) {
      const results = await d1.batch(statements.map(({ sql, params }) => prepare(sql, params)));
      return results.map(toResult);
    }
  };

  async function check() {
    const row = await d1.prepare("SELECT 1 AS ok").first();
    return row?.ok === 1;
  }

  return { pool, check };
}
