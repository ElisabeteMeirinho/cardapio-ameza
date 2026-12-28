import { before, beforeEach, after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, where, setDoc, updateDoc, serverTimestamp, writeBatch } from 'firebase/firestore';

const projectId = 'demo-ameza';
const version = '2026-12-22-piloto-v1';
const accepted = () => ({ termsVersion:version, privacyVersion:version, legalAcceptedAt:serverTimestamp() });
let env;
const merchant = uid => env.authenticatedContext(uid, { email: uid + '@example.test', email_verified: true }).firestore();
const anonymous = () => env.unauthenticatedContext().firestore();
const app = uid => ({ ownerUid: uid, ownerEmail: uid + '@example.test', businessName: 'Restaurante ' + uid,
  cnpj: '11111111111111', contactName: 'Teste', whatsapp: '47999999999', milkFree: true,
  lactoseFree: false, glutenFree: false, adaptation: false, evidence: 'Dados exclusivamente fictícios para teste.',
  status: 'approved', benefit: 'base', adminNote: '', createdAt: new Date() });
const profile = (uid, active = true) => ({ ownerUid: uid, businessName: 'Restaurante ' + uid,
  whatsapp: '47999999999', active, updatedAt: new Date() });
const dish = (uid, published) => ({ merchantUid: uid, merchantName: 'Restaurante ' + uid, name: 'Prato teste',
  price: 29.9, ingredients: 'Ingredientes fictícios', warnings: 'Cuidados fictícios', adaptations: '',
  milkFree: true, lactoseFree: false, glutenFree: false, published, createdAt: new Date() });
const publicQuery = (db, uid) => getDocs(query(collection(db, 'menuProducts'), where('merchantUid', '==', uid), where('published', '==', true)));

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const batch = writeBatch(db);
    batch.set(doc(db, 'platformAdmins/admin'), { enabled: true });
    for (const uid of ['a', 'b']) {
      batch.set(doc(db, 'partnerApplications', uid), app(uid));
      batch.set(doc(db, 'publicRestaurants', uid), profile(uid));
      batch.set(doc(db, 'menuProducts', uid + '-public'), dish(uid, true));
      batch.set(doc(db, 'menuProducts', uid + '-draft'), dish(uid, false));
    }
    await batch.commit();
  });
});
after(async () => { if (env) await env.cleanup(); });

test('público consulta catálogo ativo, perfil e pratos publicados por restaurante', async () => {
  const db = anonymous();
  await assertSucceeds(getDocs(query(collection(db, 'publicRestaurants'), where('active', '==', true))));
  await assertSucceeds(getDoc(doc(db, 'publicRestaurants/a')));
  await assertSucceeds(publicQuery(db, 'a'));
  await assertSucceeds(getDoc(doc(db, 'menuProducts/a-public')));
});
test('dados privados e rascunhos não são públicos; consultas irrestritas são negadas', async () => {
  const db = anonymous();
  await assertFails(getDoc(doc(db, 'partnerApplications/a')));
  await assertFails(getDoc(doc(db, 'menuProducts/a-draft')));
  await assertFails(getDocs(collection(db, 'menuProducts')));
  await assertFails(getDocs(query(collection(db, 'menuProducts'), where('merchantUid', '==', 'a'))));
});
test('restaurante não acessa ou modifica rascunhos e dados privados de outro restaurante', async () => {
  const db = merchant('a');
  await assertSucceeds(getDocs(query(collection(db, 'menuProducts'), where('merchantUid', '==', 'a'))));
  await assertFails(getDoc(doc(db, 'partnerApplications/b')));
  await assertFails(getDoc(doc(db, 'menuProducts/b-draft')));
  await assertFails(updateDoc(doc(db, 'menuProducts/b-public'), { published: false, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'publicRestaurants/a'), { active: false, updatedAt: serverTimestamp() }));
});
test('pessoa sem e-mail verificado não pode escrever e parceiro não se concede administração', async () => {
  const unverified = env.authenticatedContext('a', { email: 'a@example.test', email_verified: false }).firestore();
  await assertFails(updateDoc(doc(unverified, 'menuProducts/a-public'), { published: false, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(merchant('a'), 'platformAdmins/a'), { enabled: true }));
});
test('parceiro aprovado cria rascunho e publica apenas o próprio prato', async () => {
  const db = merchant('a'), ref = doc(db, 'menuProducts/a-new');
  await assertSucceeds(setDoc(ref, { ...dish('a', false), createdAt: serverTimestamp() }));
  await assertFails(getDoc(doc(anonymous(), 'menuProducts/a-new')));
  await assertSucceeds(updateDoc(ref, { published: true, updatedAt: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(anonymous(), 'menuProducts/a-new')));
  await assertFails(updateDoc(ref, { published: 'true', updatedAt: serverTimestamp() }));
});
test('admin não consegue tornar perfil e aprovação incoerentes separadamente', async () => {
  const db = merchant('admin');
  await assertFails(updateDoc(doc(db, 'partnerApplications/a'), { status: 'suspended', reviewedBy: 'admin', reviewedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'publicRestaurants/a'), { active: false, updatedAt: serverTimestamp() }));
});
test('suspensão atômica revoga imediatamente acesso público e edição, mesmo com pratos ainda publicados', async () => {
  const db = merchant('admin');
  const batch = writeBatch(db);
  batch.update(doc(db, 'partnerApplications/a'), { status: 'suspended', reviewedBy: 'admin', reviewedAt: serverTimestamp() });
  batch.set(doc(db, 'publicRestaurants/a'), { ...profile('a', false), updatedAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  await assertFails(getDoc(doc(anonymous(), 'publicRestaurants/a')));
  await assertFails(getDoc(doc(anonymous(), 'menuProducts/a-public')));
  await assertFails(publicQuery(anonymous(), 'a'));
  await assertFails(updateDoc(doc(merchant('a'), 'menuProducts/a-public'), { published: false, updatedAt: serverTimestamp() }));
  await assertSucceeds(publicQuery(anonymous(), 'b'));
  await assertSucceeds(updateDoc(doc(db, 'menuProducts/a-public'), { published: false, updatedAt: serverTimestamp() }));
});
test('solicitação nova só é aceita pendente e sem privilégios definidos pelo candidato', async () => {
  const db = merchant('candidate');
  const base = { ...app('candidate'), ...accepted(), status: 'pending', createdAt: serverTimestamp() };
  await assertFails(setDoc(doc(db, 'partnerApplications/candidate'), { ...base, status: 'approved' }));
  await assertSucceeds(setDoc(doc(db, 'partnerApplications/candidate'), base));
  await assertFails(setDoc(doc(db, 'publicRestaurants/candidate'), { ...profile('candidate'), updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(db, 'menuProducts/candidate-new'), { ...dish('candidate', false), createdAt: serverTimestamp() }));
});
test('admin aprova parceria pendente e cria perfil público no mesmo lote', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'partnerApplications/candidate'), { ...app('candidate'), termsVersion:version, privacyVersion:version, legalAcceptedAt:new Date(), status: 'pending' });
  });
  const db = merchant('admin'), batch = writeBatch(db);
  batch.update(doc(db, 'partnerApplications/candidate'), { status: 'approved', reviewedBy: 'admin', reviewedAt: serverTimestamp() });
  batch.set(doc(db, 'publicRestaurants/candidate'), { ...profile('candidate'), updatedAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(anonymous(), 'publicRestaurants/candidate')));
});

test('novo cadastro exige aceite das duas versões e hora do servidor', async () => {
  const db=merchant('legal-new'), ref=doc(db,'partnerApplications/legal-new');
  const base={...app('legal-new'),status:'pending',createdAt:serverTimestamp()};
  await assertFails(setDoc(ref,base));
  await assertFails(setDoc(ref,{...base,...accepted(),privacyVersion:'antiga'}));
  await assertFails(setDoc(ref,{...base,...accepted(),legalAcceptedAt:new Date(0)}));
  await assertSucceeds(setDoc(ref,{...base,...accepted()}));
  await assertFails(updateDoc(ref,{...accepted()}));
  await assertFails(getDoc(doc(merchant('b'),'partnerApplications/legal-new')));
});
test('cadastro legado pode registrar aceite uma única vez sem alterar outros dados', async () => {
  const db=merchant('a'),ref=doc(db,'partnerApplications/a');
  await assertFails(updateDoc(doc(merchant('b'),'partnerApplications/a'),accepted()));
  await assertFails(updateDoc(ref,{...accepted(),status:'approved',benefit:'free'}));
  await assertFails(updateDoc(ref,{...accepted(),termsVersion:'incorreta'}));
  await assertSucceeds(updateDoc(ref,accepted()));
  await assertFails(updateDoc(ref,accepted()));
});
test('aprovação sem aceite registrado é bloqueada pelo Firestore', async () => {
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'partnerApplications/old-pending'),{...app('old-pending'),status:'pending'});
  });
  const db=merchant('admin'),batch=writeBatch(db);
  batch.update(doc(db,'partnerApplications/old-pending'),{status:'approved',reviewedBy:'admin',reviewedAt:serverTimestamp()});
  batch.set(doc(db,'publicRestaurants/old-pending'),{...profile('old-pending'),updatedAt:serverTimestamp()});
  await assertFails(batch.commit());
});
