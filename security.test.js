const test = require('node:test');
const assert = require('node:assert/strict');
const {hashPassword, verifyPassword, validReading, fixedWindowLimiter} = require('./security');
test('salted scrypt hashes verify and reject incorrect or malformed passwords', () => {
 const hash = hashPassword('test-only-long-password');
 assert.equal(verifyPassword('test-only-long-password',hash), true);
 assert.equal(verifyPassword('wrong',hash), false);
 assert.equal(verifyPassword({},hash), false);
 assert.notEqual(hash,hashPassword('test-only-long-password'));
});
test('all simulated readings must be finite, numeric and bounded', () => {
 const valid = {hr:80,gsr:5,spo2:98,temp:37,deviceConnected:false};
 assert.ok(validReading(valid));
 for (const patch of [{hr:NaN},{gsr:'5'},{spo2:101},{temp:999},{deviceConnected:'false'}]) assert.ok(!validReading({...valid,...patch}));
});
test('login limiter rejects requests exceeding allowance', () => {
 let allowed=0,status=0;
 const limit=fixedWindowLimiter(2,60000);
 const res={status(n){status=n;return this},json(){}};
 for(let i=0;i<3;i++) limit({ip:'test'},res,()=>allowed++);
 assert.equal(allowed,2); assert.equal(status,429);
});
