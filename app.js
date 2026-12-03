import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {URL,KEY} from './config.js';
const $=id=>document.getElementById(id), db=createClient(URL,KEY), money=n=>Number(n).toLocaleString('cs-CZ')+' $';let user,role,products=[],basket=new Map(),settings={};
const msg=t=>$('msg').textContent=t||'', el=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;return e}, btn=(t,f)=>{const e=el('button',t);e.type='button';e.onclick=()=>run(f);return e}, run=async f=>{try{msg('');await f()}catch(e){msg(e.message||String(e))}}, check=r=>{if(r.error)throw r.error;return r.data}, staff=()=>['admin','employee'].includes(role);
async function page(p){if(p==='admin'&&!staff())return;if(['stats','discounts'].includes(p)&&role!=='admin')return;document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==p);if(p==='orders')await orders();if(p==='admin')await admin();if(p==='cart')cart();if(p==='stats')await statistics();if(p==='discounts')await manageDiscounts();if(p==='catalog'||p==='cart')await load()}
document.querySelectorAll('[data-page]').forEach(e=>e.onclick=()=>run(()=>page(e.dataset.page)));
async function load(){products=check(await db.from('products').select('*').order('name'));settings=check(await db.from('shop_settings').select('*').single());$('announcement').textContent=settings.announcement;await loadOwnDiscounts()}
let selectedCategory='all';
function render(){
 const container=$('products');container.replaceChildren();
 let bar=$('categoryBar');if(!bar){bar=el('div','');bar.id='categoryBar';container.before(bar)}
 bar.replaceChildren();bar.style.cssText='display:flex;flex-wrap:wrap;gap:10px;margin:20px 0;';
 const icons={'Destiláty':'🥃','Maso':'🥩','Nápoje':'🥛','Ostatní':'📦','Ovoce a zelenina':'🍎','Pivo':'🍺','Sladkosti':'🍫','Víno':'🍷','Základní potraviny':'🥚'};
 const categories=[...new Set(products.filter(p=>p.active).map(p=>p.category||'Ostatní'))].sort((a,b)=>a.localeCompare(b,'cs'));
 if(selectedCategory!=='all'&&!categories.includes(selectedCategory))selectedCategory='all';
 function categoryButton(name,label){const b=btn(label,()=>{selectedCategory=name;render()});b.style.cssText=`padding:12px 18px;border:1px solid #d6b469;border-radius:8px;font-weight:bold;background:${selectedCategory===name?'#d6b469':'#222'};color:${selectedCategory===name?'#111':'#d6b469'};`;b.setAttribute('aria-pressed',String(selectedCategory===name));bar.append(b)}
 categoryButton('all','📋 Všechny položky');for(const c of categories)categoryButton(c,(icons[c]||'📦')+' '+c);
 const search=$('search').value.toLowerCase();
 const filtered=products.filter(p=>p.active&&p.name.toLowerCase().includes(search)&&(selectedCategory==='all'||(p.category||'Ostatní')===selectedCategory));
 for(const p of filtered){
  const a=el('article','');a.append(el('small',p.category||'Ostatní'),el('h3',p.name),priceLabel(p));
  const controls=el('div','');controls.style.cssText='display:flex;align-items:center;gap:4px;margin:12px 0;flex-wrap:wrap;';
  const input=el('input','');input.type='number';input.min=1;input.max=100000;input.step=1;input.value=1;input.setAttribute('aria-label','Množství: '+p.name);input.style.cssText='width:85px;min-width:0;text-align:center;padding:8px;box-sizing:border-box;';
  const total=el('p','');total.style.cssText='color:#d6b469;font-weight:bold;';
  const quantity=()=>Math.max(1,Math.min(100000,Math.floor(Number(input.value)||1)));
  const updateTotal=()=>{total.textContent='Celkem: '+money(quantity()*effectivePrice(p))};
  const minus=btn('−',()=>{input.value=Math.max(1,quantity()-1);updateTotal()});
  const plus=btn('+',()=>{input.value=Math.min(100000,quantity()+1);updateTotal()});
  minus.style.padding=plus.style.padding='8px';input.oninput=updateTotal;input.onchange=()=>{input.value=quantity();updateTotal()};controls.append(minus,input,plus);
  const add=btn(p.available?'Přidat do košíku':'Nedostupné',()=>{const q=quantity(),current=basket.get(p.id)||0;if(current+q>100000)throw Error('Maximální množství je 100 000 ks.');basket.set(p.id,current+q);cart();msg(p.name+' × '+q+' přidáno do košíku');input.value=1;updateTotal()});
  add.disabled=input.disabled=minus.disabled=plus.disabled=!p.available;updateTotal();a.append(controls,total,add);container.append(a);
 }
 if(!filtered.length)container.append(el('p','Žádné suroviny nenalezeny.'));
}
$('search').oninput=render;
function cart(){let total=0;$('cartItems').replaceChildren();for(const [id,q] of basket){const p=products.find(x=>x.id===id);if(!p)continue;total+=q*effectivePrice(p);const a=el('article',p.name+' · '+money(effectivePrice(p))+' / ks '+(saving(p)?'(sleva '+money(saving(p))+'/ks) ':'')),i=el('input','');i.type='number';i.min=1;i.max=100000;i.value=q;i.onchange=()=>{basket.set(id,Math.max(1,Math.min(100000,Math.floor(Number(i.value)||1))));cart()};a.append(i,btn('Odebrat',()=>{basket.delete(id);cart()}));$('cartItems').append(a)}$('total').textContent='Celkem: '+money(total)+' · Sleva: '+money([...basket].reduce((sum,[id,q])=>sum+q*saving(products.find(p=>p.id===id)),0))}
$('auth').onsubmit=e=>{e.preventDefault();run(async()=>{
 const f=new FormData(e.target),email=f.get('email'),password=f.get('password');
 if(e.submitter?.value==='signup'){
  const name=f.get('name').trim(),company=f.get('company').trim(),phone=f.get('phone').trim();
  if(!name)throw Error('Vyplňte jméno a příjmení.');
  const result=check(await db.auth.signUp({email,password,options:{data:{full_name:name,company_name:company,phone},emailRedirectTo:location.origin}}));
  if(result.session){await session();await saveProfile(name,company,phone);await session();msg('Registrace dokončena.');}
  else msg('Registrace odeslána. Po přihlášení zkontrolujte kontaktní údaje v sekci Účet.');
 }else{check(await db.auth.signInWithPassword({email,password}));await session();msg('Přihlášeno');}
})};
async function saveProfile(name,company,phone){
 if(!user)throw Error('Nejdříve se přihlaste.');
 if(!name.trim())throw Error('Vyplňte jméno a příjmení.');
 check(await db.from('profiles').update({full_name:name.trim(),company_name:company.trim(),phone:phone.trim()}).eq('id',user.id).select('id').single());
}
async function session(){
 user=(await db.auth.getSession()).data.session?.user;
 const profile=user?check(await db.from('profiles').select('role,full_name,company_name,phone').eq('id',user.id).single()):null;
 role=profile?.role||null;$('discountNav').hidden=role!=='admin';if(role!=='admin'){$('discounts').hidden=true;$('discountList').replaceChildren();$('discountCustomer').replaceChildren();$('discountProduct').replaceChildren();}await loadOwnDiscounts();$('statsNav').hidden=role!=='admin';if(role!=='admin'){$('stats').hidden=true;$('statsContent').replaceChildren();}
 $('session').textContent=user?'Přihlášeno: '+user.email:'';
 $('auth').hidden=!!user;$('logout').hidden=!user;$('profileForm').hidden=!user;$('adminNav').hidden=!staff();if(!staff())$('admin').hidden=true;
 const f=$('profileForm').elements;
 f.name.value=profile?.full_name||'';f.company.value=profile?.company_name||'';f.phone.value=profile?.phone||'';
}
$('profileForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);await saveProfile(f.get('name'),f.get('company'),f.get('phone'));await session();msg('Kontaktní údaje uloženy.');})};
$('logout').onclick=()=>run(async()=>{check(await db.auth.signOut());orderTab='active';basket.clear();await session();await page('catalog')});
$('checkout').onsubmit=e=>{e.preventDefault();run(async()=>{if(!user)throw Error('Nejdříve se přihlaste.');if(!basket.size)throw Error('Košík je prázdný.');const before=[...basket].map(([id])=>effectivePrice(products.find(p=>p.id===id)));await load();if([...basket].some(([id],i)=>effectivePrice(products.find(p=>p.id===id))!==before[i]))throw Error('Ceny se změnily. Zkontrolujte košík a odešlete objednávku znovu.');const f=new FormData(e.target);check(await db.rpc('create_order',{p_items:[...basket].map(([product_id,quantity])=>({product_id,quantity})),p_delivery_address:f.get('address'),p_note:f.get('note')}));basket.clear();cart();orderTab='active';await page('orders');msg('Objednávka byla přijata.')})};
const statuses={pending:'Čeká',accepted:'Přijato',preparing:'Připravuje se',ready:'Připraveno',delivered:'Doručeno',cancelled:'Zrušeno'};
let orderTab='active';
async function orders(){$('orderList').replaceChildren();if(!user){$('orderList').append(el('p','Přihlaste se.'));return}const rows=check(await db.from('orders').select('*,order_items(*)').order('created_at',{ascending:false}));const tabs=[['active','📦 Aktivní'],['delivered','✅ Doručené'],['cancelled','❌ Zrušené']];const group=o=>o.status==='delivered'?'delivered':o.status==='cancelled'?'cancelled':'active';const bar=el('div','');bar.style.cssText='display:flex;flex-wrap:wrap;gap:10px;margin:12px 0 20px;';for(const [key,label] of tabs){const b=btn(label+' ('+rows.filter(o=>group(o)===key).length+')',async()=>{orderTab=key;await orders()});b.style.cssText=`padding:12px 18px;border:1px solid #d6b469;border-radius:8px;font-weight:bold;background:${orderTab===key?'#d6b469':'#222'};color:${orderTab===key?'#111':'#d6b469'};`;b.setAttribute('aria-pressed',String(orderTab===key));bar.append(b)}$('orderList').append(bar);const visible=rows.filter(o=>group(o)===orderTab);const customers=new Map();let customerError=false;if(visible.length){const result=await db.rpc('get_order_customers');if(result.error){customerError=true;}else{for(const c of result.data||[])customers.set(c.customer_id,c);}}for(const o of visible){const a=el('article',''),c=customers.get(o.customer_id);a.append(el('h3',(c?.company_name?c.company_name+' · ':'')+statuses[o.status]+' · '+money(o.total_price)),el('p','Zákazník: '+(c?.full_name||'Neuvedeno')),el('p','Podnik: '+(c?.company_name||'Neuvedeno')),el('p','Telefon: '+(c?.phone||'Neuvedeno')),el('p','Doručení: '+(o.delivery_address||'Neuvedeno')));if(o.note)a.append(el('p','Poznámka: '+o.note));for(const i of o.order_items)a.append(el('p',i.product_name+' × '+i.quantity+' · '+money(i.subtotal)));if(staff()){const s=el('select','');for(const [k,v] of Object.entries(statuses)){const opt=el('option',v);opt.value=k;s.append(opt)}s.value=o.status;a.append(s,btn('Uložit stav',async()=>{check(await db.from('orders').update({status:s.value}).eq('id',o.id));await orders()}))}$('orderList').append(a)}if(!visible.length)$('orderList').append(el('p','V této záložce nejsou žádné objednávky.'));if(customerError)msg('Kontaktní údaje se nepodařilo načíst. Objednávky jsou dostupné.');}
let adminCategory=null;
function adminCategories(){
 const container=$('manageProducts');
 let bar=$('adminCategoryBar');
 if(!bar){bar=el('div','');bar.id='adminCategoryBar';container.before(bar);}
 bar.replaceChildren();bar.style.cssText='display:flex;flex-wrap:wrap;gap:10px;margin:20px 0;';
 const categories=[...new Set(products.map(p=>p.category||'Ostatní'))].sort((a,b)=>a.localeCompare(b,'cs'));
 if(adminCategory!==null&&!categories.includes(adminCategory))adminCategory=null;
 function add(value,label){const b=btn(label,()=>{adminCategory=value;renderAdminProducts();});b.style.cssText=`padding:12px 18px;border:1px solid #d6b469;border-radius:8px;font-weight:bold;background:${adminCategory===value?'#d6b469':'#222'};color:${adminCategory===value?'#111':'#d6b469'};`;b.setAttribute('aria-pressed',String(adminCategory===value));bar.append(b);}
 add(null,'📋 Všechny položky');for(const c of categories)add(c,c);
}
function renderAdminProducts(){adminCategories();$('manageProducts').replaceChildren();for(const p of products.filter(p=>adminCategory===null||(p.category||'Ostatní')===adminCategory)){const a=el('article',p.name+' '),i=el('input','');i.type='number';i.min=0;i.step='0.01';i.value=p.price;a.append(i,btn('Uložit cenu',async()=>{check(await db.from('products').update({price:Number(i.value)}).eq('id',p.id));await admin()}),btn(p.available?'Znepřístupnit':'Zpřístupnit',async()=>{check(await db.from('products').update({available:!p.available}).eq('id',p.id));await admin()}),btn(p.active?'Skrýt':'Zobrazit',async()=>{check(await db.from('products').update({active:!p.active}).eq('id',p.id));await admin()}));$('manageProducts').append(a)}}
async function admin(){$('owner').hidden=role!=='admin';if(role!=='admin')return;await load();renderAdminProducts();$('settings').elements.accepting.checked=settings.accepting_orders;$('settings').elements.announcement.value=settings.announcement;$('users').replaceChildren();for(const u of check(await db.from('profiles').select('*'))){const a=el('article',u.full_name+' · '+u.role);if(u.role!=='admin')a.append(btn(u.role==='employee'?'Nastavit zákazníka':'Nastavit zaměstnance',async()=>{check(await db.rpc('set_user_role',{p_user_id:u.id,p_role:u.role==='employee'?'customer':'employee'}));await admin()}));$('users').append(a)}}
$('productForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);check(await db.from('products').insert({name:f.get('name'),category:f.get('category'),price:Number(f.get('price'))}));e.target.reset();await admin()})};$('settings').onsubmit=e=>{e.preventDefault();run(async()=>{check(await db.from('shop_settings').update({accepting_orders:e.target.elements.accepting.checked,announcement:e.target.elements.announcement.value}).eq('id',1));await admin();msg('Uloženo')})};
let ownDiscounts=new Map();
function effectivePrice(p){return p?Math.max(0,Math.round((Number(p.price)-(ownDiscounts.get(p.id)||0))*100)/100):0}
function saving(p){return p?Math.max(0,Math.round((Number(p.price)-effectivePrice(p))*100)/100):0}
function priceLabel(p){const a=el('p','');if(saving(p)){const old=el('del',money(p.price)+' / ks');old.style.color='#aaa';a.append(old,el('br',''),el('strong',money(effectivePrice(p))+' / ks'),el('br',''),el('small','Vaše sleva: '+money(saving(p))+' / ks'));}else a.textContent=money(p.price)+' / ks';return a;}
async function loadOwnDiscounts(){ownDiscounts.clear();if(user){const id=user.id;const rows=check(await db.from('customer_discounts').select('product_id,discount_amount').eq('customer_id',id));if(user?.id!==id)return;ownDiscounts=new Map(rows.map(r=>[r.product_id,Number(r.discount_amount)]));}render();cart();}
async function manageDiscounts(){
 if(role!=='admin')return;
 const c=$('discountCustomer'),p=$('discountProduct'),list=$('discountList'),oldC=c.value,oldP=p.value;
 const [profiles,items,rows]=await Promise.all([statsAll('profiles','id,full_name,company_name,role'),statsAll('products','id,name,price'),(async()=>{const all=[];for(let i=0;;i+=500){const batch=check(await db.from('customer_discounts').select('*').order('customer_id').order('product_id').range(i,i+499));all.push(...batch);if(batch.length<500)return all;}})()]);
 if(role!=='admin')return;
 const names=new Map(profiles.map(x=>[x.id,(x.company_name||'Bez podniku')+' · '+(x.full_name||'Bez jména')+' · '+x.id.slice(0,8)])), pm=new Map(items.map(x=>[x.id,x]));
 function options(node,entries,old){node.replaceChildren();for(const [id,label] of entries){const o=el('option',label);o.value=id;node.append(o)}if([...node.options].some(o=>o.value===old))node.value=old;}
 options(c,[['','Vyberte zákaznický účet'],...profiles.filter(x=>x.role==='customer').map(x=>[x.id,names.get(x.id)])],oldC);
 options(p,[['','Vyberte surovinu'],...items.sort((a,b)=>a.name.localeCompare(b.name,'cs')).map(x=>[x.id,x.name+' · '+money(x.price)])],oldP);
 function preview(){const item=pm.get(p.value),d=Number($('discountAmount').value)||0;$('discountPreview').textContent=item?'Běžná cena: '+money(item.price)+' / ks · Cena po slevě: '+money(Math.max(0,Number(item.price)-Math.max(0,d)))+' / ks':'';}
 function selectExisting(){const r=rows.find(x=>x.customer_id===c.value&&x.product_id===p.value);$('discountAmount').value=r?.discount_amount??'';preview();}
 c.onchange=p.onchange=selectExisting;$('discountAmount').oninput=preview;selectExisting();
 list.replaceChildren();for(const r of rows){const item=pm.get(r.product_id),a=el('article','');a.append(el('h3',names.get(r.customer_id)||'Neznámý účet'),el('p',(item?.name||'Surovina')+' · sleva '+money(r.discount_amount)+' / ks'),el('p','Cena po slevě: '+money(Math.max(0,Number(item?.price||0)-Number(r.discount_amount)))+' / ks'),btn('Upravit',()=>{c.value=r.customer_id;p.value=r.product_id;selectExisting();c.focus()}),btn('Odstranit',async()=>{if(!confirm('Odstranit tuto slevu?'))return;check(await db.from('customer_discounts').delete().eq('customer_id',r.customer_id).eq('product_id',r.product_id));await manageDiscounts();msg('Sleva odstraněna.')}));list.append(a)}if(!rows.length)list.append(el('p','Zatím nejsou nastavené žádné slevy.'));
}
$('discountForm').onsubmit=e=>{e.preventDefault();run(async()=>{if(role!=='admin')return;const customer_id=$('discountCustomer').value,product_id=$('discountProduct').value,raw=$('discountAmount').value,discount_amount=Number(raw);if(!customer_id||!product_id||!raw||!Number.isFinite(discount_amount)||discount_amount<0||discount_amount>9999999999.99)throw Error('Vyplňte platnou slevu.');check(await db.from('customer_discounts').upsert({customer_id,product_id,discount_amount},{onConflict:'customer_id,product_id'}));await manageDiscounts();msg('Sleva uložena.');})};
run(async()=>{if(KEY==='VLOZ_PUBLISHABLE_KEY')throw Error('Nejdříve nastavte veřejný klíč v config.js.');await session();await load()});

async function statsAll(table,columns){const all=[];let offset=0;while(true){const batch=check(await db.from(table).select(columns).order('id').range(offset,offset+499));all.push(...batch);if(batch.length<500)return all;offset+=batch.length;}}
async function statistics(){
 if(role!=='admin')return;
 const root=$('statsContent');root.replaceChildren(el('p','Načítám statistiky…'));
 try{
 const [rows,profiles]=await Promise.all([statsAll('orders','id,customer_id,status,total_price,created_at,order_items(product_name,quantity,subtotal)'),statsAll('profiles','id,company_name,role')]);
 if(role!=='admin')return;
 const delivered=rows.filter(o=>o.status==='delivered'), sum=a=>a.reduce((s,o)=>s+Number(o.total_price||0),0);
 const dateKey=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
 const today=dateKey(new Date()), base=new Date(today+'T12:00:00Z'), shift=n=>{const d=new Date(base);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}, week=shift(-((base.getUTCDay()+6)%7)), month=today.slice(0,7);
 const day=o=>dateKey(new Date(o.created_at));
 root.replaceChildren(el('p','Tržby pouze z doručených objednávek, podle data vytvoření (čas ČR). Týden od pondělí.'));
 const grid=el('div','');grid.className='stats-grid';
 for(const [label,value] of [['Celkové tržby',money(sum(delivered))],['Dnes',money(sum(delivered.filter(o=>day(o)===today)))],['Tento týden',money(sum(delivered.filter(o=>day(o)>=week&&day(o)<=today)))],['Tento měsíc',money(sum(delivered.filter(o=>day(o).startsWith(month))))],['Všechny objednávky',rows.length],['Aktivní',rows.filter(o=>!['delivered','cancelled'].includes(o.status)).length],['Doručené',delivered.length],['Zrušené',rows.filter(o=>o.status==='cancelled').length],['Registrovaní zákazníci',profiles.filter(p=>p.role==='customer').length]]){const a=el('article',''),v=el('div',value);v.className='stats-value';a.append(el('small',label),v);grid.append(a)}root.append(grid);
 const companies=new Map(profiles.map(p=>[p.id,p.company_name?.trim()||'Bez podniku'])), byCompany=new Map(), byProduct=new Map(), counts=new Map();
 for(const o of rows){const name=companies.get(o.customer_id)||'Bez podniku';counts.set(name,(counts.get(name)||0)+1);}
 for(const o of delivered){const name=companies.get(o.customer_id)||'Bez podniku';byCompany.set(name,(byCompany.get(name)||0)+Number(o.total_price||0));for(const i of o.order_items||[]){byProduct.set(i.product_name,(byProduct.get(i.product_name)||0)+Number(i.quantity||0));}}
 function bars(title,entries,format){const a=el('article','');a.append(el('h3',title));const max=Math.max(1,...entries.map(x=>x[1]));for(const [name,value] of entries){const r=el('div','');r.className='stats-row';const bar=el('div',''),fill=el('span','');bar.className='stats-bar';fill.style.width=Math.max(0,value/max*100)+'%';bar.append(fill);r.append(el('p',name+' · '+format(value)),bar);a.append(r)}if(!entries.length)a.append(el('p','Zatím žádná data.'));root.append(a)}
 const sorted=m=>[...m].sort((a,b)=>b[1]-a[1]);
 bars('Vývoj tržeb – posledních 14 dní',Array.from({length:14},(_,i)=>{const d=shift(i-13);return [d.split('-').reverse().join('.'),sum(delivered.filter(o=>day(o)===d))]}),money);
 bars('Tržby podle podniků',sorted(byCompany),money);bars('Objednávky podle podniků',sorted(counts),n=>n+' objednávek');bars('Nejprodávanější suroviny – TOP 10',sorted(byProduct).slice(0,10),n=>n.toLocaleString('cs-CZ')+' ks');
 }catch(e){root.replaceChildren(el('p','Statistiky se nepodařilo načíst.'));throw e;}
}
