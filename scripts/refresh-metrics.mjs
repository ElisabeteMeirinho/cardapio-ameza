// Trusted aggregation for local homologation only. No production credentials.
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {collection,getDocs,doc,setDoc,serverTimestamp} from 'firebase/firestore';
import {pathToFileURL} from 'node:url';
export async function refreshMetrics(db){
 const [restaurants,customers,orders]=await Promise.all(['partnerApplications','customerProfiles','orders'].map(name=>getDocs(collection(db,name))));
 const shops=restaurants.docs.map(d=>d.data()), all=orders.docs.map(d=>d.data()), completed=all.filter(o=>o.status==='concluido'&&Number.isSafeInteger(o.totalCents)&&o.totalCents>=0);
 const completedTotalCents=completed.reduce((sum,o)=>sum+o.totalCents,0);
 const result={restaurantsTotal:shops.length,restaurantsActive:shops.filter(r=>r.status==='approved').length,restaurantsPending:shops.filter(r=>r.status==='pending').length,
  customersTotal:customers.docs.filter(d=>d.data().testAcknowledged===true).length,ordersTotal:all.length,ordersCompleted:all.filter(o=>o.status==='concluido').length,
  ordersCancelled:all.filter(o=>o.status==='cancelado').length,ordersOpen:all.filter(o=>!['concluido','cancelado'].includes(o.status)).length,
  completedTotalCents,averageCompletedCents:completed.length?Math.round(completedTotalCents/completed.length):0,generatedAt:serverTimestamp()};
 await setDoc(doc(db,'platformMetrics','overview'),result);return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!/^127\.0\.0\.1:8080$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Somente emulador local de homologação.');
 const env=await initializeTestEnvironment({projectId:'demo-ameza'});
 try{await env.withSecurityRulesDisabled(async c=>{const m=await refreshMetrics(c.firestore());console.log('Resumo recalculado:',m.restaurantsTotal,'restaurantes,',m.customersTotal,'clientes,',m.ordersTotal,'pedidos.')});}finally{await env.cleanup()}
}
