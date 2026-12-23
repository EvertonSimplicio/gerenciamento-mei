const {mkdtempSync, rmSync, mkdirSync}=require('node:fs');
const {tmpdir}=require('node:os');const {join,resolve}=require('node:path');const assert=require('node:assert/strict');const {pathToFileURL}=require('node:url');
(async()=>{
 const {chromium}=require(process.env.MEI_PLAYWRIGHT_PATH);
 const {createApp}=await import(pathToFileURL(resolve('server/index.mjs')));
 const {openDatabase}=await import(pathToFileURL(resolve('server/database.mjs')));
 const folder=mkdtempSync(join(tmpdir(),'mei-mobile-'));
 const db=openDatabase(join(folder,'test.sqlite')); const {server}=createApp({db,staticRoot:resolve('dist'),publicOrigin:''});
 await new Promise(r=>server.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${server.address().port}`;
 let browser;
 try {
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const context=await browser.newContext({viewport:{width:320,height:640},hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base); await page.getByPlaceholder('seu@email.com').waitFor();
  async function fits(label){const r=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+2||r.left< -2)&&getComputedStyle(el).position!=='absolute'&&getComputedStyle(el).position!=='fixed'}).slice(0,5).map(el=>({tag:el.tagName,cls:el.className,text:el.textContent.slice(0,40)}))}));assert.ok(r.scroll<=r.width+2,label+' overflow '+JSON.stringify(r));}
  await fits('login 320');assert.match(await page.locator('.login-footer').innerText(),/Versão \d+\.\d+\.\d+/);
  const result=await context.request.post(base+'/api/auth/register',{data:{email:'mobile@example.invalid',password:'Mobile-test-123!',name:'Empresa de teste'}});assert.equal(result.status(),200);
  let r=await context.request.put(base+'/api/accounts',{data:{id:'a',name:'Conta com nome bastante longo para testar a quebra no celular',balance:1000,color:'bg-blue-600',type:'CHECKING'}});assert.equal(r.status(),200);
  r=await context.request.put(base+'/api/transactions',{data:{id:'t',accountId:'a',date:'2026-11-04',description:'Venda de mercadorias com descrição longa no celular',category:'Vendas',amount:123.45,type:'INCOME',hasInvoice:true}});assert.equal(r.status(),200);
  await page.reload(); await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  mkdirSync(resolve('mobile-validation'),{recursive:true});
  async function nav(label,width){const area=width<1280?page.locator('.mobile-nav'):page.locator('nav');await area.getByRole('button',{name:label,exact:true}).click();}
  for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:844});
   await nav(width<1280?'Início':'Dashboard',width); await fits('dashboard '+width);
   await nav(width<1280?'Extrato':'Lançamentos',width);await fits('transactions '+width);
   if(width===390)await page.screenshot({path:'mobile-validation/extrato-390.png',fullPage:true});
   await nav('Contas',width);await fits('accounts '+width);await page.getByRole('button',{name:'Adicionar Nova Conta'}).click();
   await page.getByRole('dialog').waitFor();await fits('account modal '+width);
   assert.equal(await page.getByRole('button',{name:/^Cor bg-/}).count(),12);
   await page.getByRole('button',{name:'Adicionar Conta',exact:true}).scrollIntoViewIfNeeded();
   if(width===390)await page.screenshot({path:'mobile-validation/conta-390.png'});
   await page.getByRole('button',{name:'Fechar conta'}).click();
   await page.getByRole('button',{name:'Novo lançamento',exact:true}).click();await page.getByRole('dialog').waitFor();await fits('transaction modal '+width);
   await page.getByRole('button',{name:'CONFIRMAR RECEBIMENTO'}).scrollIntoViewIfNeeded();await page.getByRole('button',{name:'Fechar lançamento'}).click();
   await nav('Relatórios',width);await fits('report '+width);if(width===390)await page.screenshot({path:'mobile-validation/relatorio-390.png',fullPage:true});
   await nav(width<1280?'Ajustes':'Configurações',width);await fits('settings '+width);if(width===390)await page.screenshot({path:'mobile-validation/ajustes-390.png',fullPage:true});
   await page.getByRole('button',{name:'Anotações',exact:true}).click();await page.getByRole('dialog').waitFor();await fits('notes '+width);await page.getByRole('button',{name:'Fechar anotações'}).click();
   console.log('Layout OK: '+width+'px');
  }
  await page.setViewportSize({width:390,height:844});
  await nav('Contas',390);await page.getByRole('button',{name:'Adicionar Nova Conta'}).click();
  await page.getByRole('dialog').locator('input[type="text"]').fill('Conta criada pelo celular');
  await page.getByRole('button',{name:'Adicionar Conta',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.getByText('Conta criada pelo celular',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Novo lançamento',exact:true}).click();
  await page.getByRole('dialog').getByLabel('Valor do lançamento').fill('25.50');await page.getByPlaceholder('Ex: Venda de produto X').fill('Teste mobile salvo');
  await page.getByRole('button',{name:'CONFIRMAR RECEBIMENTO'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  await nav('Extrato',390);await page.getByText('Teste mobile salvo',{exact:true}).last().waitFor();
  await page.getByRole('button',{name:'Anotações',exact:true}).click();await page.getByRole('dialog').getByLabel('Anotações',{exact:true}).fill('Nota escrita no celular');
  await page.getByRole('button',{name:'Salvar',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.reload();await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  assert.equal((await (await context.request.get(base+'/api/transactions')).json()).some(t=>t.description==='Teste mobile salvo'),true);
  assert.equal(await (await context.request.get(base+'/api/notes')).json(),'Nota escrita no celular');
  console.log('PASS: conta, lançamento e anotação salvos pelo navegador e persistentes.');
  // Reduced visual height approximates a keyboard/landscape viewport; a real phone is still required for native keyboard QA.
  await page.setViewportSize({width:390,height:320});await page.getByRole('button',{name:'Novo lançamento',exact:true}).click();await page.getByRole('dialog').waitFor();
  await page.getByRole('button',{name:'CONFIRMAR RECEBIMENTO'}).scrollIntoViewIfNeeded();
  const b=await page.getByRole('button',{name:'CONFIRMAR RECEBIMENTO'}).boundingBox();assert.ok(b.y>=0&&b.y+b.height<=320);await page.getByRole('button',{name:'Fechar lançamento'}).click();
  await nav('Relatórios',390); await page.emulateMedia({media:'print'});assert.equal(await page.locator('.report-mobile').isVisible(),false);assert.equal(await page.locator('.report-document').isVisible(),true);
  assert.deepEqual(errors,[]);console.log('PASS: dialogo em 320px de altura, impressao e nenhum erro JavaScript.');
 } finally {if(browser)await browser.close();await new Promise(r=>server.close(r));db.close();rmSync(folder,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});



