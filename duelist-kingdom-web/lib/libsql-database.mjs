// Mantém a interface SQLite usada pelos serviços e pela autenticação.
export function libsqlDatabase(client) {
  const statements = new WeakMap();
  function result(rowset) {
    return {
      success:true,
      results:rowset.rows.map(row=>Object.fromEntries(rowset.columns.map(column=>[column,typeof row[column]==='bigint'?Number(row[column]):row[column]]))),
      meta:{changes:rowset.rowsAffected,last_row_id:rowset.lastInsertRowid==null?null:Number(rowset.lastInsertRowid)},
    };
  }
  const db = {
    prepare(sql) {
      const make = (args=[]) => {
        const query={sql,args:args.map(value=>typeof value==='boolean'?Number(value):value)};
        const statement={
          bind(...values){return make(values);},
          async all(){return result(await client.execute(query));},
          async run(){return result(await client.execute(query));},
          async first(column){const row=(await statement.all()).results[0];return column?(row?.[column]??null):(row??null);},
          async raw({columnNames=false}={}) {const rows=await client.execute(query);const values=rows.rows.map(row=>rows.columns.map(column=>row[column]));return columnNames?[rows.columns,...values]:values;},
        };
        statements.set(statement,query);return statement;
      };
      return make();
    },
    async batch(batch) {
      const queries=batch.map(statement=>{const query=statements.get(statement);if(!query)throw Error('A consulta pertence a outra conexão.');return query;});
      return (await client.batch(queries,'write')).map(result);
    },
    async exec(sql){await client.executeMultiple(sql);return {count:0,duration:0};},
  };
  return db;
}
