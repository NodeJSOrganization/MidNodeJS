const app = require('./app');
const PORT = process.env.PORT || 4005;
app.listen(PORT, () => console.log(`account-ledger-service listening on :${PORT}`));
