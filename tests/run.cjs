/* End-to-end tests: node tests/run.cjs /path/to/original-backup.json */
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const BACK=process.argv[2];const ROOT=path.join(__dirname,'..');
let bump=null,down=false;const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png','.woff':'font/woff'};
const sv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]).replace(/^\/capsule-diet/,'');if(u.endsWith('/'))u+='index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end()}
 if(bump&&/\/(sw|app)\.js$/.test(u))d=Buffer.from(String(d).replaceAll('1.2.0',bump));r.writeHead(200,{'content-type':T[path.extname(u)]});r.end(d)})}).listen(8124);
const URL_='http://localhost:8124/capsule-diet/';let pass=0,failn=0;const ok=(n,c,x='')=>{c?pass++:failn++;console.log((c?'PASS ':'FAIL ')+n+(c?'':'  '+JSON.stringify(x)))};
const near=(a,b,t=.51)=>Math.abs(a-b)<=t;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fc-'));const errs=[];
const start=async(o={})=>{const c=await chromium.launchPersistentContext(dir,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,...o});c.setDefaultTimeout(6000);const p=c.pages()[0]||await c.newPage();p.on('pageerror',e=>errs.push(e.message));return[c,p]};
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('food-capsule-state')));
const idb=p=>p.evaluate(()=>Promise.resolve(Store.last).then(()=>Store.kvGet('state')));
const tab=(p,t)=>p.click(`#tabs [data-t=${t}]`);
const add=async(p,id,ate)=>{await tab(p,'foods');await p.click(`.tilebtn[data-id=${id}]`);await p.click(ate?'.pfoot .ok':'.pfoot .dk')};
const cal=p=>p.textContent('[data-cal]').then(t=>+t.replace(/,/g,''));
const lcal=p=>p.textContent('#live .big b').then(t=>+t.replace(/,/g,''));
(async()=>{
let[c,p]=await start();await p.goto(URL_);await p.waitForSelector('.nut');
let s=await st(p);ok('Library is not empty on first open',s.foods.length===73,s.foods.length);
ok('All ingredient and addition references resolve',s.foods.every(f=>[...f.ings,...f.adds].every(r=>s.foods.some(x=>x.id===r.food))));
// exact backup
await p.setInputFiles('#pickBackup',BACK);await p.waitForSelector('.pfoot [data-a=yes]');ok('Your backup: app says it holds no foods',(await p.textContent('.pbody')).includes('no foods'));
await p.click('[data-a=yes]');await p.waitForFunction(()=>!document.querySelector('.panel'));s=await st(p);
ok('Your backup: all 8 targets imported',JSON.stringify(s.goals)===JSON.stringify({cal:1600,p:110,c:180,f:50,fb:30,fm:5,na:2300,water:3000}),s.goals);ok('Your backup: library kept',s.foods.length===73);
// nutrition by hand
await tab(p,'foods');await p.click('.tilebtn[data-id=oatmeal]');ok('Oatmeal opens with only brown sugar on',await p.locator('.add1').count()===8&&await p.locator('.add1.on').count()===1&&(await p.textContent('.add1.on')).includes('Brown sugar'));
ok('Oatmeal + sugar = 150+52 = 202',await lcal(p)===202,await lcal(p));
const hand={1:21,2:52.5,3:48,4:47,5:51,6:1.5,7:56};let sum=202;for(const i in hand){await p.click(`.add1:nth-child(${+i+1}) .tog`);sum+=hand[i];const v=await lcal(p);ok(`Oatmeal addition ${i} adds ${hand[i]} kcal`,near(v,sum),[v,sum])}
await p.click('.add1:nth-child(1) .tog');ok('Deselecting sugar subtracts 52',near(await lcal(p),sum-52),await lcal(p));
await p.fill('.add1:nth-child(2) input','1/2');ok('Typing 1/2 cup blueberries updates live',near(await lcal(p),sum-52+21),await lcal(p));
for(const i of [3,4,5,6,7,8])await p.click(`.add1:nth-child(${i}) .tog`);await p.click('[data-a=pset][data-q="1.5"]');ok('1½ servings: 225 + 42 berries',near(await lcal(p),267),await lcal(p));
await p.click('.pfoot .dk');await tab(p,'today');ok('Assembled meal is one board entry',await p.locator('.ent').count()===1&&(await p.textContent('.ent')).includes('blueberries'));
ok('Planned counts separately from eaten',await cal(p)===0&&(await p.textContent('[data-plan]'))==='267');
await p.click('.chk');ok('Mark eaten moves the calories',await cal(p)===267&&(await p.textContent('[data-plan]'))==='0');await p.click('.chk');ok('Back to planned',await cal(p)===0);await p.click('.chk');
await p.click('.ent .open');ok('Reopened entry keeps its additions',await p.locator('.add1.on').count()===1);await p.click('.add1:nth-child(3) .tog');await p.click('[data-a=psave]');ok('Edited meal recalculates (+52.5)',near(await cal(p),319.5,.6),await cal(p));
await p.click('.water .add:last-child');await p.click('.water .add');await p.click('.water .less');ok('Water +500 +250 −250 = 500',await p.textContent('[data-w]')==='500');
await p.click('.water .mid');await p.fill('[data-i=wml]','450');await p.click('.x');ok('Water entry corrected to 450',await p.textContent('[data-w]')==='450');
// recipe with yield
await tab(p,'foods');await p.click('[data-a=newrecipe]');await p.fill('[data-k=name]','Test batch');for(const f of ['redlentils','squash']){await p.click('[data-a=addref][data-l=ings]');await p.click(`.res[data-id=${f}]`)}
await p.fill('.line:nth-of-type(1) input','1 1/2').catch(()=>{});await p.locator('[data-i=lq]').nth(0).fill('1 1/2');await p.locator('[data-i=lq]').nth(1).fill('4');await p.fill('[data-k=yield]','8');
let want=(172*6+63*4)/8;ok(`Recipe yield: (6×172 + 4×63) ÷ 8 = ${want}`,near(await lcal(p),want),await lcal(p));
await p.reload();await p.waitForSelector('.panel');ok('Half-finished recipe survives a refresh',await p.inputValue('[data-k=name]')==='Test batch'&&near(await lcal(p),want));
await p.click('[data-a=dsave]');s=await st(p);const rid=s.foods.at(-1).id;ok('Recipe saved',s.foods.at(-1).name==='Test batch');
await tab(p,'foods');ok('Recipe appears beside foods',await p.locator(`.tilebtn[data-id=${rid}]`).count()===1);
await p.click('.tilebtn[data-id=gloop]');{const f=Object.fromEntries(s.foods.map(f=>[f.id,f.n]));const hg=(120*8+190*6+52*8+150*10+83*425/245+6*6+6*3+140+48*16+47*16)/16;ok(`Gloop per serving matches hand maths (${hg.toFixed(1)})`,near(await lcal(p),hg),await lcal(p))}await p.click('.x');
await p.click('.tilebtn[data-id=salmon]');await p.selectOption('.qty select','g');ok('Unit switch 3 oz to 85 g keeps calories',await p.inputValue('#pq')==='85'&&near(await lcal(p),175,1),[await p.inputValue('#pq'),await lcal(p)]);await p.fill('#pq','170');ok('170 g salmon doubles it',near(await lcal(p),350,1));await p.click('.x');
await p.fill('#q','roasted veg');await p.click('.tilebtn[data-id=soup]');{const g=[431*.4,900*.45,425*83/245,411*.21,453.592*.18,226.796*.22,450*.25,280*1.08,1210*52/128,300*.14,1225*.4,450*.28,450*.2,120*1.49,340*.24,588*.17,80,382.718*1.97,20,16,6,9,6,23,7.5,32,24,6,60,3].reduce((a,b)=>a+b)/36;ok(`Soup per cup matches hand maths (${g.toFixed(1)} kcal)`,near(await lcal(p),g),await lcal(p));console.log('     soup per cup:',await p.evaluate(()=>{const f=JSON.parse(localStorage.getItem('food-capsule-state')).foods,g=i=>f.find(x=>x.id===i);return JSON.stringify([FC.perServing(g('soup'),g),FC.perServing(g('redlentils'),g)])}))}
await p.selectOption('.qty select','fl oz');ok('Soup offers red lentils, starting off',await p.locator('.add1').count()===1&&await p.locator('.add1.on').count()===0);{const a=await lcal(p);await p.click('.add1 .tog');ok('2 tbsp dry red lentils adds 86 kcal',near(await lcal(p)-a,86,1),await lcal(p)-a);await p.click('.add1 .tog');ok('Turning lentils off returns to plain soup',await lcal(p)===a)}ok('Soup: 1 cup becomes 8 fl oz',await p.inputValue('#pq')==='8',await p.inputValue('#pq'));await p.click('.x');await p.fill('#q','');
// food create with photo, duplicate, delete
const png=Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=600;const x=c.getContext('2d');x.fillStyle='#317048';x.fillRect(0,0,900,600);return c.toDataURL('image/png').split(',')[1]}),'base64');
await p.click('[data-a=newfood]');await p.click('[data-a=dsave]');ok('Blank food is refused with a reason',(await p.textContent('.err')).includes('name'));await p.fill('[data-k=name]','<b>Miso</b> soup');await p.fill('[data-k="n.cal"]','40');await p.fill('[data-k="n.fm"]','1');{const[fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-a=photo]')]);await fc.setFiles({name:'a.png',mimeType:'image/png',buffer:png})}await p.waitForSelector('.panel .sw img');await p.click('[data-a=dsave]');s=await st(p);const mid=s.foods.at(-1).id;
ok('Photo shows on the tile, name shown as plain text',await p.locator(`.tilebtn[data-id=${mid}] img`).count()===1&&(await p.textContent(`.tilebtn[data-id=${mid}] .nm`))==='<b>Miso</b> soup');
await p.click(`.tilebtn[data-id=${mid}]`);await p.click('[data-a=editfood]');await p.click('[data-a=dup]');await p.fill('[data-k=name]','Spare');await p.click('[data-a=dsave]');s=await st(p);ok('Duplicate creates a second food',s.foods.length===76);
const sp=s.foods.at(-1).id;await p.click(`.tilebtn[data-id=${sp}]`);await p.click('[data-a=editfood]');await p.click('[data-a=delfood]');await p.click('[data-a=yes]');s=await st(p);ok('Delete removes an unused food',s.foods.length===75);
// delete a food in use
await add(p,'apple',1);await tab(p,'today');let k=await cal(p);await tab(p,'foods');await p.click('.tilebtn[data-id=apple]');await p.click('[data-a=editfood]');await p.click('[data-a=delfood]');await p.click('[data-a=yes]');ok('Deleting a food on the board: gone from library',await p.locator('.tilebtn[data-id=apple]').count()===0);await tab(p,'today');ok('...but the board keeps its numbers',await cal(p)===k);await p.click('[data-a=undo]');await tab(p,'foods');ok('Undo restores the food',await p.locator('.tilebtn[data-id=apple]').count()===1);
// ingredient only, search
ok('Ingredient-only foods hidden from main screen',await p.locator('.tilebtn[data-id=salt]').count()===0);await p.fill('#q','salt');ok('...but found by search',await p.locator('.tilebtn[data-id=salt]').count()===1);await p.fill('#q','');
// edit master updates board
await p.click('.tilebtn[data-id=apple]');await p.click('[data-a=editfood]');await p.fill('[data-k="n.cal"]','195');await p.click('[data-a=dsave]');await p.keyboard.press('Escape');await tab(p,'today');ok('Editing a master food updates the board (+100)',await cal(p)===k+100,[await cal(p),k]);
// favorites
await p.click('[data-a=favnew]');await p.fill('#favname','Morning');await p.click('[data-a=favsave]');await tab(p,'favs');await p.click('[data-a=favadd]');s=await st(p);ok('Favorite adds its whole combination as planned',s.day.length===4&&s.day.slice(2).every(e=>!e.eaten)&&s.day[2].adds.length===2,s.day);
await tab(p,'settings');await p.fill('#goal-p','125');ok('Edited target saves',(await st(p)).goals.p===125);
const snap=async()=>{const x=await idb(p);return JSON.stringify([x.foods,x.day,x.water,x.favs,x.goals])};
const A=await snap();
await p.reload();await p.waitForSelector('.nut,.grid,.set');ok('Everything survives a refresh',await snap()===A);
await c.close();[c,p]=await start();await p.goto(URL_);await p.waitForSelector('.nut');ok('Everything survives closing and reopening the browser',await snap()===A);
await tab(p,'foods');ok('Photo survives closing and reopening',await p.locator(`.tilebtn[data-id=${mid}] img`).evaluate(i=>i.decode().then(()=>i.naturalWidth))===480);
// kill straight after a tap
await tab(p,'today');await p.evaluate(()=>{document.querySelector('.water .add').click();location.reload()});await p.waitForTimeout(400);await p.waitForSelector('[data-w]');ok('A tap followed instantly by a reload is not lost',await p.textContent('[data-w]')==='700',await p.textContent('[data-w]'));
await p.evaluate(()=>Store.last);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForSelector('[data-w]');ok('Losing one of the two stored copies loses nothing',await p.textContent('[data-w]')==='700');
const B=await snap();
// different day
await c.close();[c,p]=await start();await p.clock.install({time:new Date(Date.now()+5*864e5)});await p.goto(URL_);await p.waitForSelector('.nut');ok('Five days later: board, eaten marks and water unchanged',await snap()===B&&await p.textContent('[data-w]')==='700');
await p.clock.fastForward('26:00:00');ok('Left open past midnight: still unchanged',await snap()===B);await c.close();
// offline
[c,p]=await start();await p.goto(URL_);await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await p.waitForSelector('.nut');down=true;await c.setOffline(true);await p.goto(URL_);await p.waitForSelector('.nut');ok('Opens offline with data',await snap()===B);await p.click('.water .add');await p.reload();await p.waitForSelector('[data-w]');ok('Changes made offline are saved',await p.textContent('[data-w]')==='950');
await c.close();[c,p]=await start();await p.goto(URL_);await p.waitForSelector('.nut');ok('Cold start with the server unreachable',await p.textContent('[data-w]')==='950');down=false;await c.setOffline(false);
// update
const D=await snap();bump='1.2.1';await p.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));await p.waitForSelector('[data-a=update]');await Promise.all([p.waitForEvent('load'),p.click('[data-a=update]')]);await p.waitForSelector('.nut');await tab(p,'settings');ok('App update installs',(await p.textContent('#view')).includes('1.2.1'));ok('App update preserves all data',await snap()===D);
// export, wipe, reimport
let[dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-a=export]')]);const file=path.join(os.tmpdir(),'fc-export.json');await dl.saveAs(file);const j=JSON.parse(fs.readFileSync(file));ok('Backup file has board, library, favorites and photo',j.schema===4&&j.day.length===4&&j.foods.length===75&&j.favs.length===1&&Object.keys(j.photos).length===1);
await tab(p,'today');await p.click('[data-a=clear]');await p.click('[data-a=no]');ok('Canceling Clear & Restart keeps the board',await snap()===D);
await p.click('[data-a=clear]');await p.click('[data-a=yes]');s=await st(p);ok('Clear & Restart empties board and water only',!s.day.length&&!s.water.length&&s.foods.length===75&&s.favs.length===1&&s.goals.p===125);
await p.reload();await p.waitForSelector('.nut');ok('Cleared board stays cleared',(await st(p)).day.length===0);
// a brand new phone
const c2=await(await chromium.launch()).newContext({viewport:{width:390,height:844}}),q=await c2.newPage();q.on('pageerror',e=>errs.push(e.message));await q.goto(URL_);await q.waitForSelector('.nut');await q.setInputFiles('#pickBackup',file);await q.click('[data-a=yes]');await q.waitForFunction(()=>document.querySelectorAll('.ent').length===4);const x=await idb(q);ok('Restoring on a fresh device reproduces everything exactly',JSON.stringify([x.foods,x.day,x.water,x.favs,x.goals])===D);await tab(q,'foods');ok('...including the photo',await q.locator(`.tilebtn[data-id=${mid}] img`).count()===1);
await tab(q,'settings');await q.click('[data-a=unimport]');await q.click('[data-a=yes]');await q.waitForFunction(()=>JSON.parse(localStorage.getItem('food-capsule-state')).foods.length===73);ok('Undo last import works',true);
const imp=async(t)=>{await q.setInputFiles('#pickBackup',{name:'x.json',mimeType:'application/json',buffer:Buffer.from(t)});await q.waitForSelector('.pfoot');return q.textContent('.panel')};
const b0=JSON.stringify(await st(q));for(const[n,t]of[['cut-off file','{"foods":[{"na'],['unrelated JSON','{"hello":1}'],['backup from a newer version','{"foods":[],"goals":[1],"schema":9}']]){const m=await imp(t);ok(`Refuses ${n}, changes nothing`,/Can.t import/.test(m)&&JSON.stringify(await st(q))===b0);await q.click('[data-a=yes]')}
// schema 3 with content, my reconstruction of the older format
const v3={schema:3,goals:[1500,100,150,45,28,3,2000],waterGoal:2500,water:750,foods:[{id:1,name:'Old oats',serving:'1/2 cup',calories:150,protein:5,carbs:27,fat:3,fiber:4,sodium:0,additions:[{id:2,qty:.5,selected:true}]},{id:2,name:'Old butter',serving:'1 tbsp',nutrition:[102,.1,0,11.5,0,0,91],ingredientOnly:true},{name:''}],day:[{foodId:1,qty:.5,unit:'cup',eaten:true}],favorites:[{name:'Fav',items:[{foodId:1,qty:1,unit:'serving'}]}]};
await imp(JSON.stringify(v3));await q.click('[data-a=yes]');await q.waitForFunction(()=>JSON.parse(localStorage.getItem('food-capsule-state')).foods.length===2);s=await st(q);await tab(q,'today');ok('Older-format file with foods converts',s.foods.length===2&&s.goals.fm===3&&s.goals.na===2000&&s.water[0].ml===750&&s.foods[0].adds[0].on&&s.foods[1].ingOnly&&await cal(q)===150,s);
// a phone set up with the first version of the library
await q.evaluate(()=>{const s=FC.read(FC_SEED).state,old=FC_SEED.foods.filter(f=>!f.since).map(f=>f.id);s.foods=s.foods.filter(f=>old.includes(f.id)&&f.id!=='pumpkin');s.foods.find(f=>f.id==='onion').n.cal=99;s.day=[{id:'d1',food:'egg',q:2,u:'large',adds:[],eaten:true}];s.prefs={};s.rev=9000;return Store.save(s)});await q.reload();await q.waitForSelector('.nut');s=await st(q);
ok('Library update adds the soup, keeps edits and board',s.foods.some(f=>f.id==='soup')&&s.foods.find(f=>f.id==='onion').n.cal===99&&s.day.length===1&&s.foods.find(f=>f.id==='soup').ings.length===31&&s.foods.length===73,s.foods.length);
await q.evaluate(()=>{const s=JSON.parse(localStorage.getItem('food-capsule-state'));s.foods=s.foods.filter(f=>f.id!=='soup');s.rev++;return Store.save(s)});await q.reload();await q.waitForSelector('.nut');ok('A deleted starter recipe stays deleted',!(await st(q)).foods.some(f=>f.id==='soup'));
await q.evaluate(()=>{const s=FC.read(FC_SEED).state,u=s.foods.find(f=>f.id==='soup');Object.assign(u,{name:'Spiced vegetable soup',adds:[],addOn:false});s.day=[{id:'d1',food:'soup',q:2,u:'cup',adds:[],eaten:true}];s.prefs={seedVer:2};s.rev=9900;return Store.save(s)});await q.reload();await q.waitForSelector('.nut');s=await st(q);{const u=s.foods.find(f=>f.id==='soup');ok('Soup already in the app is renamed and gains lentils; board kept',u.name==='Roasted vegetable soup'&&u.adds.length===1&&!u.adds[0].on&&s.day[0].q===2&&!s.day[0].adds.length,u)}
// storage failure is loud
await q.evaluate(()=>{IDBObjectStore.prototype.put=()=>{throw new DOMException('Quota exceeded','QuotaExceededError')};Storage.prototype.setItem=()=>{throw new DOMException('Quota exceeded','QuotaExceededError')}});await q.click('.water .add');await q.waitForSelector('#bar:not([hidden])');ok('Storage failure shows a visible warning',(await q.textContent('#bar')).includes('not saved')&&(await q.textContent('.saved'))==='Not saved');
const c3=await(await chromium.launch()).newContext(),z=await c3.newPage();await z.addInitScript(()=>{IDBFactory.prototype.open=()=>{throw new Error('blocked')}});await z.goto(URL_);await z.waitForSelector('.note');ok('If storage can’t open, app stops instead of starting over blank',(await z.textContent('.note')).includes('could not be opened'));
// loops
ok('A recipe can’t contain itself',await p.evaluate(()=>{const m={a:{id:'a',kind:'recipe',ings:[{food:'b'}]},b:{id:'b',kind:'recipe',ings:[]}};return FC.loops('b','a',i=>m[i])&&!FC.loops('a','b',i=>m[i])}));
// narrow layouts
await p.reload();for(const w of [320,375,390,430]){await p.setViewportSize({width:w,height:w<375?568:812});const o=[];for(const t of['today','foods','favs','settings']){await tab(p,t);o.push(await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,[...document.querySelectorAll('.nut>div,.nut .v,.nut p,.nut h3,.water .mid,.btn,.chips button')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.slice(0,20))]))}
 await tab(p,'foods');await p.click('.tilebtn[data-id=oatmeal]');o.push(await p.evaluate(()=>[document.querySelector('.pbody').scrollWidth-document.querySelector('.pbody').clientWidth,[]]));await p.click('[data-a=editfood]');o.push(await p.evaluate(()=>[document.querySelector('.pbody').scrollWidth-document.querySelector('.pbody').clientWidth,[]]));await p.click('.x');await p.click('.x');ok(`Nothing overflows at ${w}px wide`,o.every(r=>r[0]<=0&&!r[1].length),o)}
const sm=await p.evaluate(async()=>{const out=[];for(const t of['today','foods','settings']){document.querySelector(`#tabs [data-t=${t}]`).click();out.push(...[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&(b.offsetHeight<44||b.offsetWidth<40)).map(b=>b.textContent+b.offsetHeight))}return out});ok('Touch targets are at least 44px tall',!sm.length,sm);
ok('No script errors',!errs.length,errs);console.log(`\n${pass} passed, ${failn} failed`);await c.close();sv.close();process.exit(failn?1:0);
})().catch(e=>{console.log('CRASH',e.message,errs);process.exit(1)});
