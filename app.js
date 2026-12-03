
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {URL,KEY} from './config.js';

const $=id=>document.getElementById(id),
db=createClient(URL,KEY),
money=n=>Number(n).toLocaleString('cs-CZ')+' $';

let user,role,products=[],basket=new Map(),settings={};
let selectedCategory=null;

const msg=t=>$('msg').textContent=t||'',
el=(tag,t)=>{
    const e=document.createElement(tag);
    e.textContent=t;
    return e
},
btn=(t,f)=>{
    const e=el('button',t);
    e.type='button';
    e.onclick=()=>run(f);
    return e
},
run=async f=>{
    try{msg('');await f()}
    catch(e){msg(e.message||String(e))}
},
check=r=>{
    if(r.error)throw r.error;
    return r.data
},
staff=()=>['admin','employee'].includes(role);

async function page(p){
    if(p==='admin'&&!staff())return;
    document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==p);
    if(p==='orders')await orders();
    if(p==='admin')await admin();
    if(p==='cart')cart()
}

document.querySelectorAll('[data-page]').forEach(e=>e.onclick=()=>run(()=>page(e.dataset.page)));

async function load(){
    products=check(await db.from('products').select('*').order('name'));
    settings=check(await db.from('shop_settings').select('*').single());
    $('announcement').textContent=settings.announcement;
    render();
    cart()
}

// KATEGORIE CENÍKU

const categoryIcons={
    'Ovoce a zelenina':'🍎',
    'Ovoce':'🍎',
    'Zelenina':'🥕',
    'Základní potraviny':'🥚',
    'Maso':'🥩',
    'Sladkosti':'🍫',
    'Nápoje':'🥛',
    'Destiláty':'🥃',
    'Pivo':'🍺',
    'Víno':'🍷',
    'Alkohol':'🍾',
    'Ostatní':'📦'
};

function renderCategories(){
    let bar=$('categoryBar');

    if(!bar){
        bar=el('div','');
        bar.id='categoryBar';
        bar.style.display='flex';
        bar.style.flexWrap='wrap';
        bar.style.gap='10px';
        bar.style.margin='20px 0';
        $('products').before(bar);
    }

    bar.replaceChildren();

    const categories=[...new Set(
        products.filter(p=>p.active)
        .map(p=>p.category||'Ostatní')
    )].sort((a,b)=>a.localeCompare(b,'cs'));

    if(selectedCategory!==null&&!categories.includes(selectedCategory)){
        selectedCategory=null;
    }

    const addCategory=(name,value)=>{
        const b=btn(name,()=>{
            selectedCategory=value;
            render();
        });

        b.style.padding='12px 18px';
        b.style.borderRadius='8px';
        b.style.cursor='pointer';
        b.style.fontWeight='bold';
        b.style.border='1px solid #d6b365';

        if(selectedCategory===value){
            b.style.background='#d6b365';
            b.style.color='#111';
        }else{
            b.style.background='#222';
            b.style.color='#d6b365';
        }

        b.setAttribute('aria-pressed',String(selectedCategory===value));
        bar.append(b);
    };

    addCategory('📋 Všechny položky',null);

    for(const category of categories){
        addCategory(
            (categoryIcons[category]||'📦')+' '+category,
            category
        );
    }
}

function render(){
    renderCategories();

    $('products').replaceChildren();

    const search=$('search').value.toLowerCase().trim();

    const filtered=products.filter(p=>
        p.active&&
        (selectedCategory===null||
        (p.category||'Ostatní')===selectedCategory)&&
        p.name.toLowerCase().includes(search)
    );

    for(const p of filtered){
        const a=el('article','');

        a.append(
            el('small',p.category||'Ostatní'),
            el('h3',p.name),
            el('p',money(p.price)+' / ks')
        );

        const b=btn(
            p.available?'Přidat do košíku':'Nedostupné',
            ()=>{
                basket.set(p.id,(basket.get(p.id)||0)+1);
                cart();
                msg('Přidáno do košíku');
            }
        );

        b.disabled=!p.available;
        a.append(b);
        $('products').append(a);
    }

    if(!filtered.length){
        $('products').append(
            el('p','Nebyly nalezeny žádné suroviny.')
        );
    }
}

$('search').oninput=render;

// KOŠÍK

function cart(){
    let total=0;
    $('cartItems').replaceChildren();

    for(const [id,q] of basket){
        const p=products.find(x=>x.id===id);
        if(!p)continue;

        total+=q*Number(p.price);

        const a=el('article',p.name+' · '+money(p.price)+' / ks '),
        i=el('input','');

        i.type='number';
        i.min=1;
        i.max=100000;
        i.value=q;

        i.onchange=()=>{
            basket.set(id,Math.max(1,Math.min(100000,Math.floor(Number(i.value)||1))));
            cart()
        };

        a.append(i,btn('Odebrat',()=>{
            basket.delete(id);
            cart()
        }));

        $('cartItems').append(a)
    }

    $('total').textContent='Celkem: '+money(total)
}

// PŘIHLÁŠENÍ A REGISTRACE

$('auth').onsubmit=e=>{
    e.preventDefault();

    run(async()=>{
        const f=new FormData(e.target),
        email=f.get('email'),
        password=f.get('password');

        if(e.submitter.value==='signup'){
            check(await db.auth.signUp({
                email,
                password,
                options:{
                    data:{full_name:f.get('name')},
                    emailRedirectTo:location.origin
                }
            }));

            msg('Registrace odeslána. Pokud je vyžadováno potvrzení, zkontrolujte e-mail.')
        }else{
            check(await db.auth.signInWithPassword({email,password}));
            await session();
            msg('Přihlášeno')
        }
    })
};

async function session(){
    user=(await db.auth.getSession()).data.session?.user;

    role=user?check(await db.from('profiles').select('role').eq('id',user.id).single()).role:null;

    $('session').textContent=user?'Přihlášeno: '+user.email:'';
    $('auth').hidden=!!user;
    $('logout').hidden=!user;
    $('adminNav').hidden=!staff();

    if(!staff())$('admin').hidden=true
}

$('logout').onclick=()=>run(async()=>{
    check(await db.auth.signOut());
    await session();
    await page('catalog')
});

// ODESLÁNÍ OBJEDNÁVKY

$('checkout').onsubmit=e=>{
    e.preventDefault();

    run(async()=>{
        if(!user)throw Error('Nejdříve se přihlaste.');
        if(!basket.size)throw Error('Košík je prázdný.');

        const f=new FormData(e.target);

        check(await db.rpc('create_order',{
            p_items:[...basket].map(([product_id,quantity])=>({product_id,quantity})),
            p_delivery_address:f.get('address'),
            p_note:f.get('note')
        }));

        basket.clear();
        cart();
        await page('orders');
        msg('Objednávka byla přijata.')
    })
};

// OBJEDNÁVKY

const statuses={
    pending:'Čeká',
    accepted:'Přijato',
    preparing:'Připravuje se',
    ready:'Připraveno',
    delivered:'Doručeno',
    cancelled:'Zrušeno'
};

async function orders(){
    $('orderList').replaceChildren();

    if(!user){
        $('orderList').append(el('p','Přihlaste se.'));
        return
    }

    const rows=check(await db.from('orders')
        .select('*,order_items(*)')
        .order('created_at',{ascending:false}));

    for(const o of rows){
        const a=el('article','');

        a.append(
            el('h3',statuses[o.status]+' · '+money(o.total_price)),
            el('p',o.delivery_address+' '+o.note)
        );

        for(const i of o.order_items){
            a.append(el('p',i.product_name+' × '+i.quantity+' · '+money(i.subtotal)));
        }

        if(staff()){
            const s=el('select','');

            for(const [k,v] of Object.entries(statuses)){
                const opt=el('option',v);
                opt.value=k;
                s.append(opt)
            }

            s.value=o.status;

            a.append(s,btn('Uložit stav',async()=>{
                check(await db.from('orders').update({status:s.value}).eq('id',o.id));
                await orders()
            }))
        }

        $('orderList').append(a)
    }

    if(!rows.length){
        $('orderList').append(el('p','Žádné objednávky.'));
    }
}

// ADMINISTRACE

async function admin(){
    $('owner').hidden=role!=='admin';

    if(role!=='admin')return;

    await load();

    $('manageProducts').replaceChildren();

    for(const p of products){
        const a=el('article',p.name+' '),
        i=el('input','');

        i.type='number';
        i.min=0;
        i.step='0.01';
        i.value=p.price;

        a.append(
            i,
            btn('Uložit cenu',async()=>{
                check(await db.from('products').update({price:Number(i.value)}).eq('id',p.id));
                await admin()
            }),
            btn(p.available?'Znepřístupnit':'Zpřístupnit',async()=>{
                check(await db.from('products').update({available:!p.available}).eq('id',p.id));
                await admin()
            }),
            btn(p.active?'Skrýt':'Zobrazit',async()=>{
                check(await db.from('products').update({active:!p.active}).eq('id',p.id));
                await admin()
            })
        );

        $('manageProducts').append(a)
    }

    $('settings').elements.accepting.checked=settings.accepting_orders;
    $('settings').elements.announcement.value=settings.announcement;

    $('users').replaceChildren();

    for(const u of check(await db.from('profiles').select('*'))){
        const a=el('article',u.full_name+' · '+u.role);

        if(u.role!=='admin'){
            a.append(btn(
                u.role==='employee'?'Nastavit zákazníka':'Nastavit zaměstnance',
                async()=>{
                    check(await db.rpc('set_user_role',{
                        p_user_id:u.id,
                        p_role:u.role==='employee'?'customer':'employee'
                    }));

                    await admin()
                }
            ));
        }

        $('users').append(a)
    }
}

$('productForm').onsubmit=e=>{
    e.preventDefault();

    run(async()=>{
        const f=new FormData(e.target);

        check(await db.from('products').insert({
            name:f.get('name'),
            category:f.get('category'),
            price:Number(f.get('price'))
        }));

        e.target.reset();
        await admin()
    })
};

$('settings').onsubmit=e=>{
    e.preventDefault();

    run(async()=>{
        check(await db.from('shop_settings').update({
            accepting_orders:e.target.elements.accepting.checked,
            announcement:e.target.elements.announcement.value
        }).eq('id',1));

        await admin();
        msg('Uloženo')
    })
};

run(async()=>{
    if(KEY==='VLOZ_PUBLISHABLE_KEY'){
        throw Error('Nejdříve nastavte veřejný klíč v config.js.');
    }

    await session();
    await load()
});
