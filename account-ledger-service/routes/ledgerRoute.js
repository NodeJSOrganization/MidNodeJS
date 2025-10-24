const router = require('express').Router();
const auth = require('../middleware/authMiddleware');
const c = require('../controllers/ledgerController');

router.get('/accounts/me/balance', auth, c.getMyBalance);

router.get("/accounts/:id/balance", auth, c.getBalance);
router.get("/accounts/:id/ledger", auth, c.getLedger);

router.post("/ledger/credit", auth, c.credit);
router.post("/ledger/debit", auth, c.debit);
router.post("/ledger/transfer", auth, c.transfer);

module.exports = router;