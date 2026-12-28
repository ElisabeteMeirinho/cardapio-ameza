import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,applyActionCode,signInAnonymously} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDocFromServer,terminate} from 'firebase/firestore';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {registerEmail,loginEmail,logout} from '../secure-auth.js';
import {saveCustomerProfile,submitOrder,readOrder,confirmOrder,advanceOrder} from '../secure-orders.js';
import {refreshMetrics} from '../scripts/refresh-metrics.mjs';
import {randomBytes} from 'node:crypto';
test('fluxo com cinco contas reais do Auth emulado: cadastro, pedido, acompanhamento e indicadores',async()=>{
 const projectId='demo-ameza',env=await initializeTestEnvironment({projectId}),apps=[];
 const pass=randomBytes(18).toString('hex'),suffix=randomBytes(4).toString('hex');
 async function session(label,anonymous=false){
  const app=initializeApp({projectId,apiKey:'demo-local-key',authDomain:'localhost'},label+suffix);apps.push(app);
  const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8080);
  if(anonymous){await signInAnonymously(auth);return {db,auth,user:auth.currentUser}}
  const email=label+suffix+'@example.test';await registerEmail(auth,email,pass);
  const r=await fetch('http://127.0.0.1:9099/emulator/v1/projects/'+projectId+'/oobCodes');
  const code=(await r.json()).oobCodes.find(x=>x.email===email&&x.requestType==='VERIFY_EMAIL');assert.ok(code);
  await applyActionCode(auth,code.oobCode);await logout(auth);await loginEmail(auth,email,pass);
  assert.equal(auth.currentUser.emailVerified,true);return {db,auth,user:auth.currentUser};
 }
 const denied=async fn=>assert.rejects(fn,e=>e.code==='permission-denied');
 try{
  await env.clearFirestore();
  const a=await session('loja-a'),b=await session('loja-b'),c=await session('cliente-a'),d=await session('cliente-b'),admin=await session('admin'),guest=await session('guest',true);
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();await setDoc(doc(db,'platformAdmins',admin.user.uid),{enabled:true});
   for(const shop of [a,b]){
    const uid=shop.user.uid;await setDoc(doc(db,'partnerApplications',uid),{status:'approved',businessName:'Loja teste'});
    await setDoc(doc(db,'publicRestaurants',uid),{active:true,businessName:'Loja teste'});
    await setDoc(doc(db,'menuProducts',uid),{merchantUid:uid,published:true,name:'Prato teste',price:20});
   }
  });
  const params={merchantUid:a.user.uid,items:[{productId:a.user.uid,quantity:2}],mode:'retirada',customerName:'Teste',customerPhone:'5547900000000'};
  await denied(()=>submitOrder(c.db,c.user,params));await denied(()=>submitOrder(guest.db,guest.user,params));
  for(const u of [c,d])await saveCustomerProfile(u.db,u.user,{name:'Cliente fictício',phone:'5547900000000'});
  const id=await submitOrder(c.db,c.user,params);
  await denied(()=>readOrder(d.db,d.user,id));await denied(()=>readOrder(b.db,b.user,id));
  await confirmOrder(a.db,a.user,id,0);await advanceOrder(a.db,a.user,id,'preparo');await advanceOrder(a.db,a.user,id,'pronto');await advanceOrder(a.db,a.user,id,'concluido');
  assert.equal((await readOrder(c.db,c.user,id)).status,'concluido');await denied(()=>readOrder(admin.db,admin.user,id));
  await env.withSecurityRulesDisabled(ctx=>refreshMetrics(ctx.firestore()));
  const metrics=(await getDocFromServer(doc(admin.db,'platformMetrics/overview'))).data();
  assert.equal(metrics.customersTotal,2);assert.equal(metrics.restaurantsTotal,2);assert.equal(metrics.ordersTotal,1);assert.equal(metrics.completedTotalCents,4000);
  await denied(()=>getDocFromServer(doc(c.db,'platformMetrics/overview')));
 }finally{await env.cleanup();for(const app of apps){await terminate(getFirestore(app));await deleteApp(app)}}
});
