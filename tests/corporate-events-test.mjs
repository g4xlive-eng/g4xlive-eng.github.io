import assert from 'node:assert/strict';
import catalog from '../.test-build/lib/corporate-events.js';
const {generateCorporateEvents,getMonthlyEarningsResearch,getCompanyResearch,isRoutineCorporateActivity,corporateSessionLabel,corporateEventCluster}=catalog;
const events=generateCorporateEvents(2026);
for(const ticker of ['AAPL','AMD','ARM','QCOM','ANET','LITE','NVO','PFE','AMGN','VRTX','MRNA'])assert.ok(events.some(event=>event.symbols[0]===ticker&&event.date>='2026-11-02'&&event.date<='2026-11-06'));
assert.ok(events.filter(isRoutineCorporateActivity).every(event=>event.importance===2));
assert.equal(getCompanyResearch('AMD').marketStars,3);assert.equal(getCompanyResearch('AMD').sectorStars,5);
const pfe=events.find(event=>event.symbols[0]==='PFE'&&event.corporate.kind==='earnings');assert.equal(pfe.time,undefined);assert.match(corporateSessionLabel(pfe),/晨间/);
assert.equal(new Set(events.filter(event=>event.symbols[0]==='AMD').map(corporateEventCluster)).size,1);
for(let month=1;month<=12;month++){const key=`2027-${String(month).padStart(2,'0')}`;const research=getMonthlyEarningsResearch(key);assert.ok(research.confirmed.every(event=>event.date.startsWith(key)&&!isRoutineCorporateActivity(event)));assert.ok(research.pending.every(company=>!research.confirmed.some(event=>event.symbols[0]===company.ticker)));}
assert.deepEqual(generateCorporateEvents(2029),[]);assert.throws(()=>getMonthlyEarningsResearch('2026-13'));
console.log('Corporate earnings: verified screenshot week, separate transmission, session precision, 12-month planning and no invented future dates passed.');
