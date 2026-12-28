import {watchRestaurantOrders,confirmOrder,advanceOrder} from './secure-orders.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { getFirestore, connectFirestoreEmulator, collection, doc, getDoc, getDocs, query, where, addDoc, updateDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';

const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const config = window.AMEZA_FIREBASE_CONFIG;
let auth, db, user = null, partner = null, products = [];
let publicShareContent = null;
let unsubscribeOrders, orderSession=0;

function notify(message, isError = false) {
  const node = $('notice');
  if (!node) return;
  node.textContent = message;
  node.className = isError ? 'alert error' : 'alert good';
}
function show(id, visible) { $(id)?.classList.toggle('hidden', !visible); }
function failMessage(error) {
  const messages = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'Conta não encontrada. Solicite uma parceria primeiro.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/unauthorized-domain': 'Este endereço ainda não está autorizado no Firebase Authentication.',
    'permission-denied': 'Acesso negado. Confira se a parceria foi aprovada e se as regras do Firestore estão atualizadas.',
    'auth/network-request-failed': 'Falha de rede ao acessar o Firebase. Verifique sua conexão.',
    'auth/operation-not-allowed': 'O login por e-mail e senha ainda não está ativado no Firebase Authentication.',
    'auth/unauthorized-domain': 'Este endereço ainda não está autorizado no Firebase Authentication.',
    'unavailable': 'O Firestore está indisponível no momento. Tente novamente.'
  };
  return messages[error?.code] || error?.message || 'Ocorreu um erro inesperado.';
}

if (!config?.apiKey || config.apiKey.startsWith('PREENCHA_') || !config?.projectId || config.projectId.startsWith('PREENCHA_')) {
  $('session').textContent = 'Configuração do Firebase pendente. Preencha config.js com os dados do projeto exclusivo da AMEZA.';
  notify('Siga as instruções em INSTRUCOES-FIREBASE.md antes de usar o painel.', true);
  throw new Error('Firebase da AMEZA ainda não configurado');
}

const app = initializeApp(config);
auth = getAuth(app);
db = getFirestore(app);
if(window.AMEZA_LOCAL_EMULATOR){connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});connectFirestoreEmulator(db,"127.0.0.1",8080);}

$('signin').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await signInWithEmailAndPassword(auth, event.target.email.value.trim(), event.target.password.value);
    notify('Login realizado.');
  } catch (error) {
    notify(failMessage(error), true);
  } finally {
    button.disabled = false;
  }
});
$('signout').addEventListener('click', () => signOut(auth));

onAuthStateChanged(auth, async (currentUser) => {
  const currentSession=++orderSession;
  unsubscribeOrders?.();unsubscribeOrders=null;
  $("restaurant-orders")?.replaceChildren();
  $("products")?.replaceChildren();products=[];
  $("public-menu-url").value="";$("menu-qr").replaceChildren();
  $("product-form").reset();$("product-id").value="";
  partner=null;
  user = currentUser;
  publicShareContent = null;
  if (!user) {
    show('signout', false);
    show('signin', true);
    show('workspace', false);
    $('session').textContent = 'Entre com a conta vinculada ao estabelecimento aprovado.';
    window.dispatchEvent(new Event('ameza:operacao-ready'));
    return;
  }
  show('signout', true);
  show('signin', false);
  show('workspace', false);
  $('session').textContent = `Conta: ${user.email}`;
  try {
    await currentUser.reload();
    await currentUser.getIdToken(true);
    if(currentSession!==orderSession)return;
    if (!currentUser.emailVerified) {
      notify('Confirme seu e-mail antes de acessar o painel.', true);
      return;
    }
    const application = await getDoc(doc(db, 'partnerApplications', currentUser.uid));
    if(currentSession!==orderSession)return;
    if (!application.exists()) {
      notify('Não encontramos uma solicitação de parceria nesta conta. Acesse “Solicitar parceria”.', true);
      return;
    }
    partner = application.data();
    if (partner.status !== 'approved') {
      notify(`Sua solicitação está com status “${partner.status}”. O painel é liberado após aprovação.`, true);
      return;
    }
    if(currentSession!==orderSession)return;
    show('workspace', true);
    unsubscribeOrders=watchRestaurantOrders(db,currentUser,rows=>{if(currentSession===orderSession)renderRestaurantOrders(rows,currentUser)},err=>{if(currentSession===orderSession){$('restaurant-orders').replaceChildren();$('orders-note').textContent=failMessage(err)}});
    setupPublicLink();
    await refreshProducts();
  } catch (error) {
    notify(failMessage(error), true);
  } finally {
    window.dispatchEvent(new Event('ameza:operacao-ready'));
  }
});

function shareStatus(message) {
  $('menu-share-status').textContent = message;
}
function setupPublicLink() {
  const share = window.AmezaMenuShare;
  const url = share.menuUrl(user.uid);
  publicShareContent = share.shareContent(partner.businessName, url);
  $('public-menu-url').value = url;
  $('open-menu-link').href = url;
  $('whatsapp-menu-link').href = 'https://wa.me/?text=' + encodeURIComponent(publicShareContent.message);
  shareStatus('');
  share.renderQr($('menu-qr'), url);
}

async function copyMenuText(message = false) {
  if (!publicShareContent) return;
  const copied = await window.AmezaMenuShare.copyText(message ? publicShareContent.message : publicShareContent.url);
  if (copied) shareStatus(message ? 'Mensagem de divulgação copiada.' : 'Link do cardápio copiado.');
  else {
    $('public-menu-url').select();
    shareStatus('A cópia automática não está disponível. Selecione e copie o link manualmente.');
  }
}
$('copy-menu-link').addEventListener('click', () => copyMenuText());
$('copy-menu-message').addEventListener('click', () => copyMenuText(true));
$('share-menu-link').addEventListener('click', async () => {
  if (!publicShareContent) return;
  const result = await window.AmezaMenuShare.share(publicShareContent);
  if (result === 'shared') shareStatus('Compartilhamento concluído pelo dispositivo.');
  else if (result === 'copied') shareStatus('Mensagem e link copiados. Cole no aplicativo desejado.');
  else if (result === 'unavailable') { $('public-menu-url').select(); shareStatus('Selecione e copie o link manualmente.'); }
});
$('download-qr').addEventListener('click', () => {
  if (!window.AmezaMenuShare.downloadQr($('menu-qr'), 'qr-code-cardapio-ameza.png')) shareStatus('QR Code ainda não está disponível. Use o link acima.');
});

async function refreshProducts() {
  const session=orderSession;
  const snapshot = await getDocs(query(collection(db, 'menuProducts'), where('merchantUid', '==', user.uid)));
  if(session!==orderSession)return;
  products = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  $('product-total').textContent = `${products.length} prato(s)`;
  $('products').innerHTML = products.length ? products.map((product) => `
    <article class="product-admin">
      <div class="product-admin-main">
        <div class="topline"><h3>${escapeHtml(product.name)}</h3><span class="price">${money(product.price)}</span></div>
        <p>${escapeHtml(product.ingredients)}</p>
        <p class="note">${escapeHtml(product.warnings)}</p>
        <div class="badge-row">
          ${product.milkFree ? '<span class="pill">Sem leite declarado</span>' : ''}
          ${product.lactoseFree ? '<span class="pill">Sem lactose declarado</span>' : ''}
          ${product.glutenFree ? '<span class="pill">Sem glúten declarado</span>' : ''}
          <span class="pill ${product.published ? '' : 'warn'}">${product.published ? 'Publicado' : 'Rascunho'}</span>
        </div>
      </div>
      <div class="actions">
        <button type="button" class="secondary" data-action="edit" data-id="${product.id}">Editar</button>
        <button type="button" class="secondary" data-action="toggle" data-id="${product.id}">${product.published ? 'Ocultar' : 'Publicar'}</button>
        <button type="button" class="danger" data-action="delete" data-id="${product.id}">Excluir</button>
      </div>
    </article>`).join('') : '<p class="muted">Você ainda não cadastrou pratos. Use o formulário abaixo para começar.</p>';
}

function resetForm() {
  $('product-form').reset();
  $('product-id').value = '';
  $('form-title').textContent = 'Cadastrar prato';
  $('save-product').textContent = 'Salvar prato';
  show('cancel-edit', false);
}
function startEdit(product) {
  const form = $('product-form');
  form.elements.productId.value = product.id;
  form.elements.name.value = product.name || '';
  form.elements.price.value = product.price || '';
  form.elements.ingredients.value = product.ingredients || '';
  form.elements.warnings.value = product.warnings || '';
  form.elements.adaptations.value = product.adaptations || '';
  form.elements.milk.checked = product.milkFree === true;
  form.elements.lactose.checked = product.lactoseFree === true;
  form.elements.gluten.checked = product.glutenFree === true;
  $('form-title').textContent = 'Editar prato';
  $('save-product').textContent = 'Salvar alterações';
  show('cancel-edit', true);
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('cancel-edit').addEventListener('click', resetForm);

$('product-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!user || partner?.status !== 'approved') return;
  const form = event.target;
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const ingredients = String(data.get('ingredients') || '').trim();
  const warnings = String(data.get('warnings') || '').trim();
  const price = Number(data.get('price'));
  if (!name || !ingredients || !warnings || !Number.isFinite(price) || price <= 0) {
    return notify('Preencha nome, preço, ingredientes e alergênicos/cuidados de preparo.', true);
  }
  const payload = {
    name, price, ingredients, warnings,
    adaptations: String(data.get('adaptations') || '').trim(),
    milkFree: data.has('milk'), lactoseFree: data.has('lactose'), glutenFree: data.has('gluten')
  };
  const id = String(data.get('productId') || '').trim();
  const button = $('save-product');
  button.disabled = true;
  try {
    if (id) {
      await updateDoc(doc(db, 'menuProducts', id), { ...payload, updatedAt: serverTimestamp() });
      notify('Prato atualizado.');
    } else {
      await addDoc(collection(db, 'menuProducts'), {
        ...payload,
        merchantUid: user.uid,
        merchantName: partner.businessName,
        published: false,
        createdAt: serverTimestamp()
      });
      notify('Prato cadastrado como rascunho. Revise e publique quando estiver pronto.');
    }
    resetForm();
    await refreshProducts();
  } catch (error) {
    notify(failMessage(error), true);
  } finally {
    button.disabled = false;
  }
});

$('products').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const product = products.find((item) => item.id === button.dataset.id);
  if (!product) return;
  const action = button.dataset.action;
  if (action === 'edit') return startEdit(product);
  if (action === 'delete' && !confirm(`Excluir o prato “${product.name}”? `)) return;
  button.disabled = true;
  try {
    if (action === 'toggle') {
      await updateDoc(doc(db, 'menuProducts', product.id), { published: !product.published, updatedAt: serverTimestamp() });
      notify(product.published ? 'Prato ocultado do cardápio público.' : 'Prato publicado no cardápio público.');
    } else if (action === 'delete') {
      await deleteDoc(doc(db, 'menuProducts', product.id));
      notify('Prato excluído.');
      if ($('product-id').value === product.id) resetForm();
    }
    await refreshProducts();
  } catch (error) {
    notify(failMessage(error), true);
  } finally {
    button.disabled = false;
  }
});

function renderRestaurantOrders(rows,currentUser){
 const box=$('restaurant-orders');box.replaceChildren();$('orders-note').textContent=rows.length+' pedido(s)';
 const statusNames={novo:'Novo',confirmado:'Confirmado',preparo:'Em preparo',pronto:'Pronto para retirada',entrega:'Saiu para entrega',concluido:'Concluído',cancelado:'Cancelado'};
 const labels={confirmado:'Confirmar',preparo:'Iniciar preparo',pronto:'Pronto para retirada',entrega:'Saiu para entrega',concluido:'Concluir',cancelado:'Cancelar'};
 for(const o of rows){
  const a=document.createElement('article');a.className='order-card';
  const h=document.createElement('h3');h.textContent='Pedido '+o.id.slice(-6)+' · '+(statusNames[o.status]||o.status);a.append(h);
  const add=t=>{const p=document.createElement('p');p.textContent=t;a.append(p)};
  add(o.customerName+' · '+o.mode);for(const i of o.items)add(i.quantity+'× '+i.name+(i.note?' — '+i.note:''));
  if(o.note)add('Observação: '+o.note);
  if(o.address)add([o.address.street,o.address.number,o.address.neighborhood,o.address.city,o.address.state,o.address.complement].filter(Boolean).join(', '));
  add('Subtotal: '+money(o.subtotalCents/100)+(o.totalCents==null?' · frete a confirmar':' · Total: '+money(o.totalCents/100)));
  const steps={novo:['confirmado','cancelado'],confirmado:['preparo','cancelado'],preparo:[o.mode==='entrega'?'entrega':'pronto','cancelado'],pronto:['concluido'],entrega:['concluido']}[o.status]||[];
  let fee;if(o.status==='novo'&&o.mode==='entrega'){const lab=document.createElement('label');lab.textContent='Frete (R$)';fee=document.createElement('input');fee.type='number';fee.min=0;fee.max=1000;fee.step='0.01';fee.value='0';lab.append(fee);a.append(lab)}
  for(const step of steps){const b=document.createElement('button');b.textContent=labels[step];b.onclick=async()=>{b.disabled=true;try{if(currentUser!==auth.currentUser)throw Error('Sessão alterada.');if(step==='confirmado'){if(fee&&!fee.checkValidity())throw Error('Frete inválido');await confirmOrder(db,currentUser,o.id,fee?Math.round(Number(fee.value)*100):0)}else await advanceOrder(db,currentUser,o.id,step)}catch(e){$('orders-note').textContent=failMessage(e)}finally{b.disabled=false}};a.append(b)}
  if(o.whatsappOptIn&&/^55[1-9][0-9]{9,10}$/.test(o.customerPhone||'')){
    const link=document.createElement('a');link.className='btn secondary';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Enviar status pelo WhatsApp';link.href='https://wa.me/'+o.customerPhone+'?text='+encodeURIComponent('Olá! Seu pedido '+o.id.slice(-6)+' está: '+(statusNames[o.status]||o.status)+'.');a.append(link);
  }box.append(a);
 }
}
