const { scryptSync, timingSafeEqual, randomBytes } = require('node:crypto');
function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
function verifyPassword(password, stored) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 256 ||
      typeof stored !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt, digest] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, 'hex'));
}
const {validReading}=require('./public/simulation');
function fixedWindowLimiter(max, windowMs) {
  const entries = new Map();
  return (req,res,next) => {
    const now = Date.now();
    for (const [key,entry] of entries) if (now >= entry.until) entries.delete(key);
    const key = req.ip;
    if (!entries.has(key) && entries.size >= 10000) return res.status(429).json({error:'Try again later'});
    const entry = entries.get(key) || {count:0,until:now + windowMs};
    entry.count++; entries.set(key,entry);
    if (entry.count > max) return res.status(429).json({error:'Request limit exceeded',message:'Too many requests; try later.'});
    next();
  };
}
module.exports = {hashPassword, verifyPassword, validReading, fixedWindowLimiter};
