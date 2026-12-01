const {mkdtempSync,rmSync}=require('node:fs');const {tmpdir}=require('node:os');const {join,resolve}=require('node:path');const {pathToFileURL}=require('node:url');const assert=require('node:assert/strict');
(async()=>{
 const {chromium}=require(process.env.MEI_PLAYWRIGHT_PATH);
 const {createApp}=await import(pathToFileURL(resolve('server/index.mjs')));const {openDatabase}=await import(pathToFileURL(resolve('server/database.mjs')));
 const dir=mkdtempSync(join(tmpdir(),'mei-company-ui-'));const db=openDatabase(join(dir,'test.sqlite'));const {server}=createApp({db,staticRoot:resolve('dist'),publicOrigin:''});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;let browser;
 try{
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:844}});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await ctx.request.post(base+'/api/auth/register',{data:{name:'Teste',email:'companies@example.invalid',password:'Password123!'}});
  const list=await (await ctx.request.get(base+'/api/companies')).json();const a=list[0].id;
  const call=async(path,method,data,id)=>{const r=await ctx.request.fetch(base+'/api'+path,{method,data,headers:{'X-Company-Id':id}});assert.ok(r.ok(),await r.text());return r.json();};
  const p=await call('/profile','GET',undefined,a);await call('/profile','PUT',{...p,meiName:'Empresa A',cnpj:'11111111000111'},a);
  await call('/accounts','PUT',{id:'a',name:'Banco A',balance:0,color:'bg-blue-600'},a);
  await call('/transactions','PUT',{id:'nov',accountId:'a',date:'2026-11-04',description:'Venda A novembro',amount:100,type:'INCOME',category:'Vendas'},a);
  await call('/transactions','PUT',{id:'jan',accountId:'a',date:'2026-01-01',description:'Venda A janeiro',amount:50,type:'INCOME',category:'Vendas'},a);
  await call('/notes','PUT',{content:'Nota A exclusiva'},a);
  await page.goto(base);await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  await page.getByRole('button',{name:'Minhas empresas',exact:true}).click();await page.getByRole('button',{name:'Adicionar empresa',exact:true}).click();
  await page.getByLabel('Nome da empresa',{exact:true}).fill('Empresa B');await page.getByLabel('CNPJ da nova empresa').fill('22.222.222/0001-22');await page.getByRole('button',{name:'Cadastrar empresa',exact:true}).click();
  await page.getByRole('combobox',{name:'Empresa selecionada'}).getByRole('option',{name:/Empresa B/}).waitFor({state:'attached'});
  const b=await page.getByRole('combobox',{name:'Empresa selecionada'}).inputValue();assert.notEqual(a,b);
  assert.equal((await call('/transactions','GET',undefined,b)).length,0);
  await call('/accounts','PUT',{id:'b',name:'Banco B',balance:0,color:'bg-blue-600'},b);
  await call('/transactions','PUT',{id:'b',accountId:'b',date:'2026-11-04',description:'Venda B',amount:700,type:'INCOME',category:'Vendas'},b);
  await page.reload();await page.getByRole('combobox',{name:'Empresa selecionada'}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Empresa selecionada'}).inputValue(),b);
  const tab=await ctx.newPage();await tab.goto(base);await tab.getByRole('combobox',{name:'Empresa selecionada'}).waitFor();await tab.getByRole('combobox',{name:'Empresa selecionada'}).selectOption(a);
  await tab.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Empresa selecionada'}).inputValue(),b,'tabs select independently');
  await page.locator('.mobile-nav').getByRole('button',{name:'Relatórios',exact:true}).click();
  await page.getByLabel('Ano do relatório').selectOption('2026');await page.getByLabel('Mês do relatório').selectOption('-1');
  assert.match(await page.locator('.report-mobile').innerText(),/700,00/);assert.match(await page.locator('.report-mobile').innerText(),/Empresa B/);
  await page.getByRole('combobox',{name:'Empresa selecionada'}).selectOption(a);await page.getByLabel('Mês do relatório').waitFor();
  await page.getByLabel('Mês do relatório').selectOption('-1');assert.match(await page.locator('.report-mobile').innerText(),/150,00/);assert.doesNotMatch(await page.locator('.report-mobile').innerText(),/Empresa B|700,00/);
  await page.getByLabel('Mês do relatório').selectOption('0');assert.match(await page.locator('.report-mobile').innerText(),/50,00/);
  await page.getByLabel('Mês do relatório').selectOption('1');assert.match(await page.locator('.report-mobile').innerText(),/Nenhum lançamento/,'empty month stays selected');
  await page.getByRole('button',{name:'Anotações',exact:true}).click();assert.equal(await page.getByRole('dialog').getByLabel('Anotações',{exact:true}).inputValue(),'Nota A exclusiva');await page.getByRole('button',{name:'Fechar anotações'}).click();
  await page.getByRole('combobox',{name:'Empresa selecionada'}).selectOption(b);await page.getByLabel('Mês do relatório').waitFor();await page.getByRole('button',{name:'Anotações',exact:true}).click();assert.equal(await page.getByRole('dialog').getByLabel('Anotações',{exact:true}).inputValue(),'');await page.getByRole('button',{name:'Fechar anotações'}).click();
  await page.emulateMedia({media:'print'});assert.match(await page.locator('.print-area').innerText(),/22222222000122/);assert.doesNotMatch(await page.locator('.print-area').innerText(),/11111111000111/);
  await page.emulateMedia({media:'screen'});await page.setViewportSize({width:320,height:640});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:'mobile-validation/empresas-320.png',fullPage:true});assert.deepEqual(errors,[]);
  console.log('PASS: cadastro de empresa, seleção persistente, abas independentes, notas isoladas, relatório mensal/anual e impressão do CNPJ correto; 320px sem overflow.');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));db.close();rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

