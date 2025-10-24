require('dotenv').config();
const express = require('express');
const cors = require('cors');
const routes = require('./routes/ledgerRoute');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const origins = (process.env.CORS_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean);
app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    return cb(null, origins.length ? origins.includes(origin) : true);
  },
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','Idempotency-Key']
}));

app.use('/api', routes);

module.exports = app;
