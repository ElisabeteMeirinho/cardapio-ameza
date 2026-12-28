import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {getAuth,connectAuthEmulator,sendEmailVerification} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,getDocFromServer,getDocs,collection,query,where} from 'firebase/firestore';
import {observeIdentity,loginGoogle,loginEmail,registerEmail,logout} from './secure-auth.js';
import {saveCustomerProfile,submitOrder,watchMyOrders,saveCustomerAddress,normalizePhone} from './secure-orders.js';
const $=id=>document.getElementById(id), show=(id,v)=>$(id).hidden=!v, note=msg=>$('notice').textContent=msg;
const money=c=>Number(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const statusNames={novo:'Recebido',confirmado:'Confirmado',preparo:'Em preparo',pronto:'Pronto para retirada',entrega:'Saiu para entrega',concluido:'Concluído',cancelado:'Cancelado'};
const cfg=window.AMEZA_FIREBASE_CONFIG;
if(!cfg?.projectId||cfg.projectId.startsWith('PREENCHA_')){note('O Firebase exclusivo de homologação precisa ser configurado.');throw Error('Configuração de homologação ausente');}
const app=initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
if(window.AMEZA_LOCAL_EMULATOR){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}
let user,profile,unsubscribe,revision=0,products=[],addresses=[],cart=new Map(),storeId=new URLSearchParams(location.search).get('loja');
function reset(){unsubscribe?.();unsubscribe=null;profile=null;products=[];addresses=[];cart.clear();$('orders').replaceChildren();$('cart').replaceChildren();$('profile-form').reset();$('order-form').reset();$('saved-address').replaceChildren(new Option('Novo endereço',''));show('address-fields',false);for(const id of ['login','verify','profile','checkout','history','logout'])show(id,false);}
function error(e){note(e?.code==='permission-denied'?'Acesso negado ou cadastro incompleto. Verifique sua conta.':e?.message||'Não foi possível concluir.');}
function buttonTask(btn,fn){btn.disabled=true;return Promise.resolve().then(fn).catch(error).finally(()=>btn.disabled=false)}
async function sync(current){
 const rev=++revision;reset();user=current;
 if(!current){show('login',true);note('Entre ou crie uma conta.');return;}
 show('logout',true);
 await current.reload();await current.getIdToken(true);if(rev!==revision)return;
 if(!current.emailVerified||current.isAnonymous){show('verify',true);note('É necessário confirmar seu e-mail.');return;}
 const snapshot=await getDocFromServer(doc(db,'customerProfiles',current.uid));if(rev!==revision)return;
 show('profile',true);
 if(!snapshot.exists()){note('Complete o cadastro antes de fazer pedidos.');$('profile-form').elements.name.value=current.displayName||'';return;}
 profile=snapshot.data();$('profile-form').elements.name.value=profile.name;$('profile-form').elements.phone.value=profile.phone;$('profile-form').elements.ack.checked=profile.testAcknowledged===true;
 note('Cadastro ativo.');show('history',true);
 unsubscribe=watchMyOrders(db,current,rows=>{if(rev===revision)renderHistory(rows)},e=>{if(rev===revision)error(e)});
 const result=await getDocs(collection(db,'customerProfiles',current.uid,'addresses'));if(rev!==revision)return;
 addresses=result.docs.map(d=>({id:d.id,...d.data()}));
 $('saved-address').replaceChildren(new Option('Novo endereço',''),...addresses.map(a=>new Option(a.street+', '+a.number,a.id)));
 if(storeId)await loadStore(storeId,rev);
}
observeIdentity(auth,u=>sync(u).catch(error),error);
$('logout').onclick=()=>logout(auth).catch(error);
$('google').onclick=e=>buttonTask(e.target,()=>loginGoogle(auth));
$('email-form').onsubmit=e=>{e.preventDefault();const f=e.target,b=e.submitter;buttonTask(b,()=>b.value==='register'?registerEmail(auth,f.email.value,f.password.value):loginEmail(auth,f.email.value,f.password.value))};
$('check-email').onclick=e=>buttonTask(e.target,()=>sync(auth.currentUser));
$('resend').onclick=e=>buttonTask(e.target,async()=>{await sendEmailVerification(auth.currentUser);note('Mensagem de verificação solicitada.');});
$('profile-form').onsubmit=e=>{e.preventDefault();const f=e.target;buttonTask(e.submitter,async()=>{const phone=normalizePhone(f.elements.phone.value);if(!/^55[1-9][0-9]{9,10}$/.test(phone))throw Error('Informe um telefone brasileiro com DDD.');await saveCustomerProfile(db,user,{name:f.elements.name.value,phone});await sync(auth.currentUser);})};
async function loadStore(id,rev=revision){
 const r=await getDocFromServer(doc(db,'publicRestaurants',id));if(rev!==revision)return;
 if(!r.exists()||!r.data().active)throw Error('Restaurante indisponível.');
 const s=await getDocs(query(collection(db,'menuProducts'),where('merchantUid','==',id),where('published','==',true)));if(rev!==revision)return;
 storeId=id;products=s.docs.map(d=>({id:d.id,...d.data()}));$('store-name').textContent=r.data().businessName;cart.clear();show('checkout',true);renderCart();
}
function updateTotal(){let total=0;for(const [id,item] of cart)total+=Math.round(products.find(p=>p.id===id).price*100)*item.quantity;$('subtotal').textContent='Subtotal: '+money(total)}
function renderCart(){
 const box=$('cart');box.replaceChildren();
 for(const p of products){
  const line=document.createElement('div');line.className='cart-line';const desc=document.createElement('strong');desc.textContent=p.name+' · '+money(Math.round(p.price*100));
  const qty=document.createElement('input');qty.type='number';qty.min=0;qty.max=10;qty.value=cart.get(p.id)?.quantity||0;qty.setAttribute('aria-label','Quantidade de '+p.name);
  const label=document.createElement('label');label.textContent='Observação de '+p.name;const n=document.createElement('input');n.maxLength=300;n.value=cart.get(p.id)?.note||'';label.append(n);
  qty.oninput=()=>{let q=Math.max(0,Math.min(10,Math.trunc(Number(qty.value)||0)));qty.value=q;if(q){if(!cart.has(p.id)&&cart.size>=3){qty.value=0;note('Limite provisório de 3 produtos distintos em homologação.');return}cart.set(p.id,{quantity:q,note:n.value})}else cart.delete(p.id);updateTotal()};
  n.oninput=()=>{if(cart.has(p.id))cart.get(p.id).note=n.value};line.append(desc,qty,label);box.append(line);
 }updateTotal();
}
const form=$('order-form');
form.elements.mode.onchange=()=>show('address-fields',form.elements.mode.value==='entrega');
$('saved-address').onchange=()=>{const a=addresses.find(x=>x.id===$('saved-address').value);for(const key of ['street','number','neighborhood','city','state','postalCode','complement'])form.elements[key].value=a?.[key]||(key==='state'?'SC':'');};
form.onsubmit=e=>{e.preventDefault();buttonTask(e.submitter,async()=>{
 if(!profile||!user?.emailVerified||!cart.size)throw Error('Complete o cadastro e selecione produtos.');
 const mode=form.elements.mode.value;let address=null;if(mode==='entrega'){address=Object.fromEntries(['street','number','neighborhood','city','state','postalCode','complement'].map(k=>[k,form.elements[k].value.trim()]));address.state=address.state.toUpperCase();address.postalCode=address.postalCode.replace(/\D/g,'');if(!address.street||!address.number||!address.neighborhood||!address.city||!address.state)throw Error('Complete o endereço de entrega.')}
 const id=await submitOrder(db,user,{merchantUid:storeId,items:[...cart].map(([productId,item])=>({productId,...item})),mode,address,customerName:profile.name,customerPhone:profile.phone,whatsappOptIn:form.elements.whatsapp.checked,note:form.elements.note.value});
 cart.clear();renderCart();note('Pedido enviado! Acompanhe em Meus pedidos.');$('history').scrollIntoView();
 if(address&&form.elements.saveAddress.checked){try{await saveCustomerAddress(db,user,address);const result=await getDocs(collection(db,'customerProfiles',user.uid,'addresses'));addresses=result.docs.map(d=>({id:d.id,...d.data()}));$('saved-address').replaceChildren(new Option('Novo endereço',''),...addresses.map(a=>new Option(a.street+', '+a.number,a.id)));}catch{note('Pedido enviado; não foi possível salvar o endereço.');}}
 })};
function renderHistory(rows){const box=$('orders');box.replaceChildren();if(!rows.length){box.textContent='Você ainda não tem pedidos.';return;}
 for(const o of rows){const a=document.createElement('article');a.className='order-card';const h=document.createElement('strong');h.textContent=statusNames[o.status]||o.status;const p=document.createElement('p');p.textContent=o.items.map(i=>i.quantity+'× '+i.name).join(', ')+' · '+money(o.totalCents??o.subtotalCents)+(o.totalCents==null?' (frete a confirmar)':'');const date=document.createElement('p');date.textContent=o.createdAt?.toDate?.().toLocaleString('pt-BR')||'';const b=document.createElement('button');b.textContent='Pedir novamente';b.onclick=()=>buttonTask(b,async()=>{await loadStore(o.merchantUid);for(const i of o.items)if(products.some(p=>p.id===i.productId))cart.set(i.productId,{quantity:i.quantity,note:i.note});renderCart();note('Revise disponibilidade, quantidades e preços atuais antes de enviar.');$('checkout').scrollIntoView()});a.append(h,p,date,b);box.append(a);}
}
