const {test}=require('node:test');const assert=require('node:assert/strict');
const {createHarness}=require('./helpers/loadTypeScript.cjs');
const user={id:'driver-id',username:'driver-test',role:'Driver',isActive:true,token:'driver-token'};
test('trip summary uses server totals across all pages and keeps cancellations separate',async()=>{
 const totals={all:130,ASSIGNED:20,active:70,COMPLETED:50,CANCELLED:10};
 const harness=createHarness(async url=>{const status=new URL(url).searchParams.get('status');return new Response(JSON.stringify({success:true,data:{trips:[],total:totals[status],page:1,totalPages:totals[status],limit:1}}));});
 harness.values.set('user',JSON.stringify(user));const service=harness.load('src/features/driver/services/tripService.ts');
 const result=await service.getTripSummary();assert.deepEqual(JSON.parse(JSON.stringify(result)),{total:130,assigned:20,inProgress:50,unfinished:70,completed:50,cancelled:10});
 assert.equal(harness.requests.length,5);assert.ok(harness.requests.every(r=>r.options.headers.get('Authorization')==='Bearer driver-token'));
});
test('new summary response requires no per-status fallback requests',async()=>{
 const summary={total:200,assigned:10,inProgress:30,unfinished:40,completed:150,cancelled:10};
 const harness=createHarness(async()=>new Response(JSON.stringify({success:true,data:{trips:[],summary,total:200,page:1,totalPages:200,limit:1}})));
 harness.values.set('user',JSON.stringify(user));const result=await harness.load('src/features/driver/services/tripService.ts').getTripSummary();
 assert.equal(result.completed,150);assert.equal(harness.requests.length,1);
});
test('popup retrieves only the selected trip and retains exact declared cargo',async()=>{
 const detail={id:'trip-02',bookingId:'booking-02',containers:[{id:'cont-id',containerNo:'TEST1234567',cargoType:'Hàng khô',grossWeightKg:31250,sealNumber:'SEAL-02',currentYardLocation:'A01.02.02.2'}]};
 const harness=createHarness(async()=>new Response(JSON.stringify({success:true,data:{order:detail}})));harness.values.set('user',JSON.stringify(user));
 const result=await harness.load('src/features/driver/services/tripService.ts').getTransportOrderDetail('trip-02');
 assert.match(harness.requests[0].url,/transport-orders\/trip-02$/);assert.equal(result.containers[0].grossWeightKg,31250);assert.equal(result.containers[0].sealNumber,'SEAL-02');
});
test('incident submission uses the authenticated trip endpoint and fails when the backend rejects it',async()=>{
 const harness=createHarness(async()=>new Response(JSON.stringify({success:false,message:'Chuyến không thuộc tài xế.'}),{status:403}));harness.values.set('user',JSON.stringify(user));
 const service=harness.load('src/features/driver/services/tripService.ts');await assert.rejects(()=>service.reportTripIncident('trip-02',{category:'YARD',urgency:'NORMAL',description:'Sự cố tại điểm giao nhận.'}),/không thuộc/);
 assert.equal(harness.requests[0].options.method,'POST');assert.match(harness.requests[0].url,/driver\/trips\/trip-02\/incidents$/);
});
test('connection errors hide server addresses and implementation details',async()=>{
 const harness=createHarness(async()=>{throw Error('network');});harness.values.set('user',JSON.stringify(user));
 await assert.rejects(()=>harness.load('src/features/driver/services/tripService.ts').getMyTrips(),error=>!error.message.includes('localhost')&&!error.message.includes('backend')&&error.message.includes('kết nối'));
});
