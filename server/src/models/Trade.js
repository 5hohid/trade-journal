const mongoose = require('mongoose');
const C = require('../constants');

const num = { type: Number, required: true };

// A chart photo is stored as a small JPEG/PNG/WEBP data URL. The website compresses it to 50 KB or less
// (about 68,300 characters once encoded), so 70,000 is a safe ceiling.
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const tradeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dt: { type: Date, required: true },
    market: { type: String, enum: C.MARKETS, required: true },
    marketOther: { type: String, trim: true, maxlength: 30, default: '' },
    direction: { type: String, enum: C.DIRECTIONS, required: true },
    strategy: { type: String, enum: C.STRATEGIES, required: true },
    strategyOther: { type: String, trim: true, maxlength: 60, default: '' },
    timeFrame: { type: String, enum: C.TIMEFRAMES, required: true },
    timeFrameOther: { type: String, trim: true, maxlength: 20, default: '' },
    session: { type: String, enum: C.SESSIONS, required: true },
    entry: num,
    sl: num,
    close: num,
    exit: { type: String, enum: C.EXITS, required: true },
    size: { type: Number, required: true, min: 0 },
    rr: { type: Number, default: null },
    pnl: num,
    hasPhoto: { type: Boolean, default: false },
    // select:false keeps the heavy photo out of normal trade lists. It is fetched one trade at a time.
    photo: {
      type: String, default: '', select: false, maxlength: 70000,
      validate: { validator: (v) => !v || PHOTO_RE.test(v), message: 'Photo must be a JPEG, PNG or WEBP image' }
    }
  },
  { timestamps: true }
);

tradeSchema.index({ user: 1, dt: -1 });

module.exports = mongoose.models.Trade || mongoose.model('Trade', tradeSchema);
