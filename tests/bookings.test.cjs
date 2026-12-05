const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHarness}=require("./helpers/loadTypeScript.cjs");
const user={id:"driver-login",username:"driver",role:"Driver",isActive:true,token:"session-jwt"};
test("arrival uses the current booking version and the authenticated login",async()=>{
 const updated={id:"booking-id",dispatch:{status:"ready",version:3}};
 const harness=createHarness(async()=>new Response(JSON.stringify({success:true,data:{booking:updated}}),{status:200}));
 harness.values.set("user",JSON.stringify(user));
 const service=harness.load("src/features/bookings/bookingService.ts");
 assert.deepEqual(JSON.parse(JSON.stringify(await service.updateBookingArrival({id:"booking-id",dispatch:{version:2}},"arrive"))),updated);
 const request=harness.requests[0];
 assert.equal(request.url,"http://localhost:3001/api/booking-dispatch/booking-id/arrive");
 assert.equal(request.options.headers.get("Authorization"),"Bearer session-jwt");
 assert.deepEqual(JSON.parse(request.options.body),{expectedVersion:2});
});
test("first arrival sends version zero; conflicting commands are not retried automatically",async()=>{
 const harness=createHarness(async()=>new Response(JSON.stringify({success:false,message:"Điều phối vừa thay đổi."}),{status:409}));
 harness.values.set("user",JSON.stringify(user));
 const service=harness.load("src/features/bookings/bookingService.ts");
 await assert.rejects(service.updateBookingArrival({id:"booking-id",dispatch:null},"arrive"),/vừa thay đổi/);
 assert.equal(harness.requests.length,1);
 assert.deepEqual(JSON.parse(harness.requests[0].options.body),{expectedVersion:0});
 assert.ok(harness.values.get("user"));
});

test("unapproved bookings cannot expose an appointment even when a proposed time exists",()=>{
 const {canViewAppointment}=createHarness(()=>{}).load("src/features/bookings/bookingPresentation.ts");
 const pending={status:"pending",appointmentStart:"2030-10-18T02:00:00Z",approvedAt:null};
 assert.equal(canViewAppointment(pending.status),false);
 for(const status of ["rejected","canceled","cancelled","expired"]) assert.equal(canViewAppointment(status),false);
});

test("approved schedules remain viewable in history without granting another gate entry",()=>{
 const {canViewAppointment,isApproved}=createHarness(()=>{}).load("src/features/bookings/bookingPresentation.ts");
 for(const status of ["approved","ready","APPROVED"]) assert.equal(canViewAppointment(status),true);
 for(const status of ["checked_in","completed"]){
  assert.equal(canViewAppointment(status),true);
  assert.equal(isApproved(status),false);
 }
});

test("a future appointment shows the exact arrival opening and appointment time in Vietnam", () => {
  const { arrivalBlockNotice } = createHarness().load("src/features/bookings/bookingPresentation.ts");
  const booking = { appointmentStart: "2026-12-01T02:30:00Z", coordination: { canArrive: false } };

  const notice = arrivalBlockNotice(booking, "2026-11-28T02:29:59.999Z");
  assert.equal(notice.title, "Chưa mở xác nhận đến cổng");
  assert.match(notice.detail, /Có thể xác nhận từ .*09:30.*28\/11\/2026/);
  assert.match(notice.detail, /Giờ hẹn vào cảng .*09:30.*01\/12\/2026/);

  assert.equal(arrivalBlockNotice(booking, "2026-11-28T02:30:00Z").title, "Chưa thể xác nhận đến cổng");
  assert.equal(arrivalBlockNotice({ ...booking, appointmentStart: "" }).title, "Chưa có khung giờ hẹn");
});

test("the server controls whether the arrival action is available", () => {
  const { arrivalBlockNotice } = createHarness().load("src/features/bookings/bookingPresentation.ts");
  const booking = { appointmentStart: "2026-12-01T02:30:00Z", coordination: { canArrive: true } };
  assert.equal(arrivalBlockNotice(booking, "2026-11-20T05:00:00Z"), null);
});
