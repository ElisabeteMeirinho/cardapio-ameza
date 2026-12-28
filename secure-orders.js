// API de aplicação. As regras Firestore são a autoridade, não os controles de interface.
import {collection,doc,query,where,onSnapshot,getDocFromServer,runTransaction,serverTimestamp,updateDoc,setDoc,deleteDoc} from 'firebase/firestore';

const uidOf=user=>{if(!user?.uid)throw new Error('Autenticação necessária.');return user.uid;};
export const priceToCents=price=>{
  if(typeof price!=='number'||!Number.isFinite(price)||price<=0||price>9999)throw new Error('Preço inválido.');
  return Math.round(price*100);
};

export async function submitOrder(db,user,{merchantUid,items,mode,address=null,customerName,customerPhone='',whatsappOptIn=false,note=''}){
  const customerUid=uidOf(user);
  if(!Array.isArray(items)||items.length<1||items.length>3)throw new Error('Escolha de 1 a 3 itens.');
  const target=doc(collection(db,'orders'));
  await runTransaction(db,async tx=>{
    const snapshots=await Promise.all(items.map(i=>tx.get(doc(db,'menuProducts',i.productId))));
    const lines=snapshots.map((snap,i)=>{
      const p=snap.data(),item=items[i];
      if(!p||p.merchantUid!==merchantUid||p.published!==true)throw new Error('Produto indisponível.');
      if(!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>10)throw new Error('Quantidade inválida.');
      return {productId:snap.id,name:p.name,quantity:item.quantity,unitPriceCents:priceToCents(p.price),note:String(item.note??'').trim()};
    });
    const subtotalCents=lines.reduce((sum,i)=>sum+i.quantity*i.unitPriceCents,0);
    tx.set(target,{customerUid,merchantUid,items:lines,subtotalCents,deliveryFeeCents:null,totalCents:null,mode,
      address:mode==='retirada'?null:address,customerName:String(customerName??'').trim(),
      customerPhone:normalizePhone(customerPhone),whatsappOptIn:whatsappOptIn===true,note:String(note??'').trim(),
      status:'novo',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  });
  return target.id;
}
const byDate=(a,b)=>(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0);
const list=(db,field,user,onValue,onError)=>onSnapshot(query(collection(db,'orders'),where(field,'==',uidOf(user))),snapshot=>{
  onValue(snapshot.docs.map(d=>({id:d.id,...d.data()})).sort(byDate));
},onError);
export const watchMyOrders=(db,user,onValue,onError)=>list(db,'customerUid',user,onValue,onError);
export const watchRestaurantOrders=(db,user,onValue,onError)=>list(db,'merchantUid',user,onValue,onError);
export const watchOrder=(db,user,id,onValue,onError)=>{
  uidOf(user);
  return onSnapshot(doc(db,'orders',id),snapshot=>onValue(snapshot.exists()?{id:snapshot.id,...snapshot.data()}:null),onError);
};
export async function readOrder(db,user,id){
  uidOf(user);
  const snapshot=await getDocFromServer(doc(db,'orders',id));
  return snapshot.exists()?{id:snapshot.id,...snapshot.data()}:null;
}
// O restaurante confirma o valor de frete; ainda não é confirmação de pagamento.
export async function confirmOrder(db,user,id,deliveryFeeCents){
  uidOf(user);
  if(!Number.isInteger(deliveryFeeCents)||deliveryFeeCents<0||deliveryFeeCents>100000)throw new Error('Frete inválido.');
  const ref=doc(db,'orders',id);
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref),d=snap.data();
    if(!d||d.merchantUid!==user.uid||d.status!=='novo')throw new Error('Pedido indisponível para confirmação.');
    if(d.mode==='retirada'&&deliveryFeeCents!==0)throw new Error('Retirada não tem taxa de entrega.');
    tx.update(ref,{status:'confirmado',deliveryFeeCents,totalCents:d.subtotalCents+deliveryFeeCents,updatedAt:serverTimestamp()});
  });
}
export async function advanceOrder(db,user,id,status){
  uidOf(user);
  if(!['preparo','pronto','entrega','concluido','cancelado'].includes(status))throw new Error('Etapa inválida.');
  await updateDoc(doc(db,'orders',id),{status,updatedAt:serverTimestamp()});
}
export const cancelOrder=(db,user,id)=>advanceOrder(db,user,id,'cancelado');
export const normalizePhone=value=>{
  const digits=String(value??'').replace(/\D/g,'');
  return digits.length===10||digits.length===11?'55'+digits:digits;
};
export async function saveCustomerProfile(db,user,{name,phone}){
  const ref=doc(db,'customerProfiles',uidOf(user));
  await runTransaction(db,async tx=>{
    const old=await tx.get(ref);
    tx.set(ref,{name:String(name).trim(),phone:normalizePhone(phone),testAcknowledged:true,
      createdAt:old.exists()?old.data().createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  });
}
export async function saveCustomerAddress(db,user,address,id=null){
  const parent=collection(db,'customerProfiles',uidOf(user),'addresses');
  const ref=id?doc(parent,id):doc(parent);
  await setDoc(ref,address);return ref.id;
}
export const removeCustomerAddress=(db,user,id)=>deleteDoc(doc(db,'customerProfiles',uidOf(user),'addresses',id));
