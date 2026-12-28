import {before,beforeEach,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,query,where,setDoc,updateDoc,deleteDoc,serverTimestamp,writeBatch} from 'firebase/firestore';
let env;
const auth=(uid)=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true,firebase:{sign_in_provider:'password'}}).firestore();
const guest=(uid)=>env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore();
const visitor=()=>env.unauthenticatedContext().firestore();
const r=(db,id)=>doc(db,'orders',id);
const addr={street:'Rua de Teste',number:'10',neighborhood:'Centro',city:'Itajaí',state:'SC',postalCode:'',complement:''};
const line=(productId='a-pub',overrides={})=>({productId,name:'Prato teste',quantity:2,unitPriceCents:2990,note:'Sem talheres',...overrides});
const order=(customer='c1',merchant='a',overrides={})=>({customerUid:customer,merchantUid:merchant,items:[line(merchant+'-pub')],subtotalCents:5980,deliveryFeeCents:null,totalCents:null,mode:'entrega',address:addr,customerName:'Cliente Teste',customerPhone:'5547900000000',whatsappOptIn:true,note:'Teste',status:'novo',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),...overrides});
const stage=(status,extras={})=>({status,updatedAt:serverTimestamp(),...extras});
const confirm=()=>stage('confirmado',{deliveryFeeCents:500,totalCents:6480});
const ownQuery=(db,field,uid)=>getDocs(query(collection(db,'orders'),where(field,'==',uid)));
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-ameza',firestore:{rules:readFileSync('firestore.rules','utf8')}})});
beforeEach(async()=>{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),b=writeBatch(db);
  b.set(doc(db,'platformAdmins/admin'),{enabled:true});
  for(const uid of ['a','b','suspended']){
   b.set(doc(db,'partnerApplications',uid),{status:uid==='suspended'?'suspended':'approved',businessName:'Restaurante '+uid});
   b.set(doc(db,'publicRestaurants',uid),{active:uid!=='suspended',businessName:'Restaurante '+uid});
   for(const published of [true,false]) b.set(doc(db,'menuProducts',uid+(published?'-pub':'-draft')),{merchantUid:uid,published,name:'Prato teste',price:29.9});
  }
  for(let i=1;i<=3;i++)b.set(doc(db,'menuProducts','a-pub-'+i),{merchantUid:'a',published:true,name:'Prato teste',price:29.9});
  b.set(r(db,'a1'),order('c1','a'));
  b.set(r(db,'a2'),order('c2','a'));
  b.set(r(db,'b1'),order('c2','b'));
  b.set(r(db,'g1'),order('g1','a'));
  b.set(r(db,'s1'),order('c2','suspended'));
  b.set(doc(db,'customerProfiles/c1'),{name:'Cliente Um',phone:'5547900000000',testAcknowledged:true,createdAt:new Date(),updatedAt:new Date()});
  b.set(doc(db,'customerProfiles/c2'),{name:'Cliente Dois',phone:'5547900000000',testAcknowledged:true,createdAt:new Date(),updatedAt:new Date()});
  b.set(doc(db,'customerProfiles/c1/addresses/home'),addr);
  b.set(doc(db,'customerProfiles/c2/addresses/home'),addr);
  await b.commit();
 });
});
after(async()=>{await env?.cleanup()});
test('cliente autenticado cria pedido com preço de catálogo validado; visitante sem identidade não cria',async()=>{
 await assertSucceeds(setDoc(r(auth('c1'),'new'),order()));
 await assertFails(setDoc(r(visitor(),'anon'),order()));
 await assertFails(setDoc(r(auth('c1'),'spoof'),order('c2')));
 await assertFails(setDoc(r(env.authenticatedContext('unverified',{email_verified:false,firebase:{sign_in_provider:'password'}}).firestore(),'unverified'),order('unverified')));
});
test('cliente vê seu pedido, não pedidos alheios por URL direta nem lista irrestrita',async()=>{
 const db=auth('c1');
 await assertSucceeds(getDoc(r(db,'a1')));
 assert.equal((await ownQuery(db,'customerUid','c1')).size,1);
 await assertFails(getDoc(r(db,'a2')));
 await assertFails(getDoc(r(db,'b1')));
 await assertFails(ownQuery(db,'customerUid','c2'));
 await assertFails(getDocs(collection(db,'orders')));
 await assertFails(getDoc(r(visitor(),'a1')));
});
test('dois restaurantes só leem pedidos atribuídos ao próprio UID',async()=>{
 for(const [uid,own,other,count] of [['a','a1','b1',3],['b','b1','a1',1]]){
  const db=auth(uid);
  await assertSucceeds(getDoc(r(db,own)));
  assert.equal((await ownQuery(db,'merchantUid',uid)).size,count);
  await assertFails(getDoc(r(db,other)));
  await assertFails(ownQuery(db,'merchantUid',uid==='a'?'b':'a'));
  await assertFails(getDocs(collection(db,'orders')));
 }
});
test('administrador comum não lê dados privados de pedidos sem mecanismo de suporte autorizado',async()=>{
 await assertFails(getDoc(r(auth('admin'),'a1')));
 await assertFails(getDocs(collection(auth('admin'),'orders')));
 await assertFails(updateDoc(r(auth('admin'),'a1'),confirm()));
});
test('visitante e conta sem cadastro não podem criar pedidos, mesmo com token autenticado',async()=>{
 await assertFails(setDoc(r(guest('g2'),'guest-new'),order('g2')));
 await assertFails(getDoc(r(guest('g1'),'g1')));
 await assertFails(setDoc(r(auth('unregistered'),'no-profile'),order('unregistered')));
 await assertFails(setDoc(doc(guest('g2'),'customerProfiles/g2'),{name:'Visitante',phone:'5547900000000',testAcknowledged:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 const c=auth('new-client');
 await assertSucceeds(setDoc(doc(c,'customerProfiles/new-client'),{name:'Novo cliente',phone:'5547900000000',testAcknowledged:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(r(c,'registered'),order('new-client')));
});
test('nega preço, subtotal, frete ou status forjados no pedido inicial',async()=>{
 const db=auth('c1');
 for(const [id,patch] of Object.entries({price:{items:[line('a-pub',{unitPriceCents:1})],subtotalCents:2},subtotal:{subtotalCents:1},fee:{deliveryFeeCents:0,totalCents:5980},status:{status:'confirmado'},extra:{admin:true}})){
  await assertFails(setDoc(r(db,id),order('c1','a',patch)));
 }
});
test('nega produto de outro restaurante, rascunho, suspenso, quantidade inválida ou lista vazia',async()=>{
 const db=auth('c1');
 for(const [id,patch] of Object.entries({wrong:{items:[line('b-pub')]},draft:{items:[line('a-draft')]},quantity:{items:[line('a-pub',{quantity:0})]},empty:{items:[]},tooMany:{items:Array(4).fill(line())},badNote:{items:[line('a-pub',{note:'x'.repeat(301)})]}})){
  await assertFails(setDoc(r(db,id),order('c1','a',patch)));
 }
 await assertFails(setDoc(r(db,'suspended'),order('c1','suspended')));
 await assertSucceeds(setDoc(r(db,'three'),order('c1','a',{items:[line(),line('a-pub-1'),line('a-pub-2')],subtotalCents:17940})));
});
test('cliente não muda status para confirmado, não muda restaurante, não altera itens nem exclui',async()=>{
 const db=auth('c1');
 await assertFails(updateDoc(r(db,'a1'),confirm()));
 await assertFails(updateDoc(r(db,'a1'),{merchantUid:'b',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(r(db,'a1'),{customerUid:'c2',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(r(db,'a1'),{items:[line('a-pub',{quantity:1})],updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(r(db,'a1')));
 await assertFails(updateDoc(r(db,'a2'),stage('cancelado')));
 await assertSucceeds(updateDoc(r(db,'a1'),stage('cancelado')));
});
test('restaurante não altera, exclui nem aceita pedido alheio ou transfere propriedade',async()=>{
 const db=auth('a');
 await assertFails(updateDoc(r(db,'b1'),confirm()));
 await assertFails(deleteDoc(r(db,'b1')));
 await assertFails(deleteDoc(r(db,'a1')));
 await assertFails(updateDoc(r(db,'a1'),{...confirm(),customerUid:'c2'}));
 await assertFails(updateDoc(r(db,'a1'),{...confirm(),merchantUid:'b'}));
 await assertFails(updateDoc(r(db,'a1'),{...confirm(),address:{...addr,street:'Outra Rua'}}));
 await assertFails(updateDoc(r(db,'a1'),{...confirm(),subtotalCents:1}));
});
test('restaurante confirma o frete e total, etapas válidas; não pode saltar etapas nem revisar valor arbitrariamente',async()=>{
 const db=auth('a');
 await assertFails(updateDoc(r(db,'a1'),stage('entrega')));
 await assertFails(updateDoc(r(db,'a1'),stage('confirmado',{deliveryFeeCents:500,totalCents:1})));
 await assertSucceeds(updateDoc(r(db,'a1'),confirm()));
 await assertFails(updateDoc(r(db,'a1'),stage('preparo',{deliveryFeeCents:1,totalCents:5981})));
 await assertFails(updateDoc(r(auth('c1'),'a1'),stage('cancelado')));
 await assertSucceeds(updateDoc(r(db,'a1'),stage('preparo')));
 await assertFails(updateDoc(r(db,'a1'),stage('pronto')));
 await assertSucceeds(updateDoc(r(db,'a1'),stage('entrega')));
 await assertSucceeds(updateDoc(r(db,'a1'),stage('concluido')));
 await assertFails(updateDoc(r(db,'a1'),stage('novo')));
 assert.equal((await getDoc(r(auth('c1'),'a1'))).data().totalCents,6480);
});
test('restaurante suspenso perde acesso a pedidos; cliente que fez pedido preserva leitura',async()=>{
 await assertFails(getDoc(r(auth('suspended'),'s1')));
 await assertFails(updateDoc(r(auth('suspended'),'s1'),confirm()));
 await assertSucceeds(getDoc(r(auth('c2'),'s1')));
});
test('retirada não aceita endereço nem cobrança de entrega; WhatsApp precisa contato quando solicitado',async()=>{
 const c=auth('c1'),a=auth('a');
 await assertFails(setDoc(r(c,'pickup-with-address'),order('c1','a',{mode:'retirada'})));
 await assertFails(setDoc(r(c,'bad-phone'),order('c1','a',{customerPhone:'',whatsappOptIn:true})));
 await assertSucceeds(setDoc(r(c,'pickup'),order('c1','a',{mode:'retirada',address:null,customerPhone:'',whatsappOptIn:false})));
 await assertFails(updateDoc(r(a,'pickup'),confirm()));
 await assertSucceeds(updateDoc(r(a,'pickup'),stage('confirmado',{deliveryFeeCents:0,totalCents:5980})));
 await assertSucceeds(updateDoc(r(a,'pickup'),stage('preparo')));
 await assertFails(updateDoc(r(a,'pickup'),stage('entrega')));
 await assertSucceeds(updateDoc(r(a,'pickup'),stage('pronto')));
});
test('perfil e endereço privado somente do titular, sem acesso cruzado de restaurantes, admin ou clientes',async()=>{
 const c1=auth('c1');
 await assertSucceeds(getDoc(doc(c1,'customerProfiles/c1')));
 await assertSucceeds(getDocs(collection(c1,'customerProfiles/c1/addresses')));
 await assertSucceeds(setDoc(doc(c1,'customerProfiles/c1/addresses/work'),addr));
 await assertSucceeds(updateDoc(doc(c1,'customerProfiles/c1'),{name:'Nome atualizado',updatedAt:serverTimestamp()}));
 for(const db of [auth('c2'),auth('a'),auth('admin'),visitor(),guest('g1')]){
  await assertFails(getDoc(doc(db,'customerProfiles/c1')));
  await assertFails(getDoc(doc(db,'customerProfiles/c1/addresses/home')));
  await assertFails(getDocs(collection(db,'customerProfiles/c1/addresses')));
  await assertFails(setDoc(doc(db,'customerProfiles/c1/addresses/bad'),addr));
  await assertFails(updateDoc(doc(db,'customerProfiles/c1'),{name:'Invadido',updatedAt:serverTimestamp()}));
 }
 await assertFails(setDoc(doc(c1,'customerProfiles/c1/addresses/invalid'),{...addr,secret:'x'}));
});

test('adaptador de pedidos: envio, acompanhamento em tempo real e isolamento entre sessões',async()=>{
 const {submitOrder,readOrder,watchOrder,confirmOrder,advanceOrder,saveCustomerAddress}=await import('../secure-orders.js');
 const c=auth('c1'),m=auth('a'),other=auth('c2');
 const id=await submitOrder(c,{uid:'c1'},{merchantUid:'a',items:[{productId:'a-pub',quantity:2,note:'Teste'}],mode:'entrega',address:addr,customerName:'Cliente Teste'});
 assert.equal((await readOrder(c,{uid:'c1'},id)).subtotalCents,5980);
 await assertFails(readOrder(other,{uid:'c2'},id));
 await assertFails(readOrder(auth('b'),{uid:'b'},id));
 let unsubscribe;
 try {
  const confirmed=new Promise((resolve,reject)=>{
   unsubscribe=watchOrder(c,{uid:'c1'},id,value=>{if(value?.status==='confirmado')resolve(value)},reject);
  });
  await confirmOrder(m,{uid:'a'},id,500);
  let timer;
  try{
   const result=await Promise.race([confirmed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tempo limite do acompanhamento')),5000)})]);
   assert.equal(result.totalCents,6480);
  }finally{clearTimeout(timer)}
 }finally{unsubscribe?.()}
 await advanceOrder(m,{uid:'a'},id,'preparo');
 assert.equal((await readOrder(c,{uid:'c1'},id)).status,'preparo');
 await assertFails(advanceOrder(other,{uid:'c2'},id,'entrega'));
 const aid=await saveCustomerAddress(c,{uid:'c1'},addr);
 await assertFails(getDoc(doc(other,'customerProfiles/c1/addresses',aid)));
});

test('indicadores reais do banco ficam disponíveis apenas ao admin, sem dados pessoais e sem aceitar escritas do navegador',async()=>{
 const {refreshMetrics}=await import('../scripts/refresh-metrics.mjs');
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();await updateDoc(r(db,'a1'),{status:'concluido',totalCents:6480});
  await updateDoc(r(db,'a2'),{status:'cancelado'});await refreshMetrics(db);
 });
 const admin=auth('admin'),d=(await getDoc(doc(admin,'platformMetrics/overview'))).data();
 assert.equal(d.restaurantsTotal,3);assert.equal(d.restaurantsActive,2);assert.equal(d.customersTotal,2);
 assert.equal(d.ordersTotal,5);assert.equal(d.ordersCompleted,1);assert.equal(d.ordersCancelled,1);assert.equal(d.ordersOpen,3);
 assert.equal(d.completedTotalCents,6480);assert.equal(d.averageCompletedCents,6480);
 assert.ok(!Object.hasOwn(d,'customerPhone')&&!Object.hasOwn(d,'address'));
 for(const db of [auth('a'),auth('c1'),visitor(),guest('g1')])await assertFails(getDoc(doc(db,'platformMetrics/overview')));
 for(const db of [admin,auth('a'),auth('c1')])await assertFails(setDoc(doc(db,'platformMetrics/overview'),{ordersTotal:100000}));
 await assertFails(getDoc(r(admin,'a1')));
});
test('cadastro exige telefone, confirmação de teste e data de criação imutável',async()=>{
 const db=auth('new-client'),ref=doc(db,'customerProfiles/new-client');
 const profile={name:'Cliente fictício',phone:'5547900000000',testAcknowledged:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertFails(setDoc(ref,{...profile,phone:''}));await assertFails(setDoc(ref,{...profile,testAcknowledged:false}));
 await assertSucceeds(setDoc(ref,profile));await assertFails(updateDoc(ref,{createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(ref));
});
