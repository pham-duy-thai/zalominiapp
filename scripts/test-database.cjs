// Parse semicolon properties without treating semicolons in braced credentials as separators.
function databaseProperties(url) {
  if (typeof url !== 'string' || !url.startsWith('sqlserver://')) {
    throw new Error('A SQL Server TEST_DATABASE_URL is required.');
  }
  const first = url.indexOf(';');
  if (first < 0) throw new Error('Database properties are required.');
  const properties = new Map();
  let rest = url.slice(first + 1);
  while (rest.trim()) {
    const key = rest.match(/^\s*([^=;]+)=/);
    if (!key) throw new Error('Invalid test connection properties.');
    const name = key[1].trim().toLowerCase();
    rest = rest.slice(key[0].length);
    let value = '';
    if (rest.startsWith('{')) {
      let closed = false;
      for (let i = 1; i < rest.length; i++) {
        if (rest[i] === '}') {
          if (rest[i + 1] === '}') {
            value += '}';
            i++;
            continue;
          }
          rest = rest.slice(i + 1).trimStart();
          if (rest && !rest.startsWith(';')) throw new Error('Invalid braced value.');
          rest = rest.slice(1);
          closed = true;
          break;
        }
        value += rest[i];
      }
      if (!closed) throw new Error('Unclosed braced value.');
    } else {
      const end = rest.indexOf(';');
      value = (end < 0 ? rest : rest.slice(0, end)).trim();
      rest = end < 0 ? '' : rest.slice(end + 1);
    }
    const canonical = name === 'initial catalog' ? 'database' : name;
    if (properties.has(canonical)) throw new Error('Duplicate test connection property.');
    properties.set(canonical, value);
  }
  return properties;
}
function assertTestDatabaseUrl(url) {
  const database = require('./application-database.cjs').assertApplicationDatabase(url);
  if (!database.toLowerCase().endsWith('_test'))
    throw new Error('The dedicated test database name must end in _test.');
  return database;
}
module.exports = { assertTestDatabaseUrl, databaseProperties };
