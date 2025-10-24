exports.mapSqlUniqueTo409 = (err) => {
  // SQL Server unique violation: 2601/2627
  if (err && (err.number === 2601 || err.number === 2627)) return true;
  return false;
};
