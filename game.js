import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
const $=s=>document.querySelector(s), viewport=$('#viewport');
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x101820); scene.fog=new THREE.Fog(0x101820,12,34);
const camera=new THREE.PerspectiveCamera(54,1,.1,100); camera.position.set(0,4.2,9);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false}); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15; viewport.prepend(renderer.domElement);
const hemi=new THREE.HemisphereLight(0xb8c9d6,0x28201a,2.0);scene.add(hemi);
const key=new THREE.DirectionalLight(0xffd8a3,3.0);key.position.set(-5,9,6);key.castShadow=true;key.shadow.mapSize.set(2048,2048);scene.add(key);
const fill=new THREE.PointLight(0x8aaec4,18,20);fill.position.set(4,4,2);scene.add(fill);
const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2(), loader=new GLTFLoader();let interactables=[],activeObj=null,room='office',caseAccepted=false,hasArrived=false,clues=[],notes=[],asked={},suspects=[],cameraTarget=new THREE.Vector3(0,1,0),drag=false,lastX=0,lastY=0,yaw=0,pitch=.24;

const loadingUI={items:new Map(),total:0,settled:0};
function safeText(id,value){const el=document.getElementById(id);if(el)el.textContent=value}
function renderLoading(){
 const list=$('#modelLoadingList');if(!list)return;list.innerHTML='';
 for(const item of loadingUI.items.values()){
  const row=document.createElement('div');row.className='model-row '+item.state;
  const name=document.createElement('span');name.textContent=item.name;
  const state=document.createElement('span');state.className='model-state';
  state.textContent=item.state==='done'?'Yüklendi':item.state==='failed'?'Yüklenemedi':item.state==='loading'?`Yükleniyor · ${item.percent}%`:'Bekliyor';
  row.append(name,state);list.append(row);
 }
 const progress=loadingUI.total?Math.round([...loadingUI.items.values()].reduce((s,x)=>s+(x.state==='done'||x.state==='failed'?100:x.state==='loading'?x.percent:0),0)/loadingUI.total):0;
 const bar=$('#loadingBar');if(bar)bar.style.width=progress+'%';
 safeText('loadingPercent',progress+'%');safeText('loadingCount',`${loadingUI.settled} / ${loadingUI.total} model`);
 const active=[...loadingUI.items.values()].find(x=>x.state==='loading');
 if(loadingUI.settled<loadingUI.total)safeText('loadingStatus',active?`${active.name} yükleniyor...`:'3D modeller hazırlanıyor...');
 else{
  const failed=[...loadingUI.items.values()].filter(x=>x.state==='failed').length;
  safeText('loadingStatus',failed?`${failed} model yüklenemedi; sahne yine de açılıyor.`:'Tüm modeller yüklendi. Sahne hazır!');
  const box=$('#loading');if(box){box.dataset.ready='true';setTimeout(()=>box.style.display='none',failed?2600:650)}
 }
}
function beginModelLoading(models){
 loadingUI.items.clear();loadingUI.total=models.length;loadingUI.settled=0;
 for(const model of models)loadingUI.items.set(model.path,{name:model.name,state:'waiting',percent:0});
 const box=$('#loading');if(box){box.dataset.ready='false';box.style.display='flex'}renderLoading();
}
function loadTrackedModel(path,pos,scale,name,desc){
 const item=loadingUI.items.get(path);if(item){item.state='loading';item.percent=0;renderLoading()}
 loader.load(path,g=>{
  if(item){item.state='done';item.percent=100;loadingUI.settled++;renderLoading()}
  const m=g.scene;m.position.set(...pos);m.scale.setScalar(scale);m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
  scene.add(m);m.userData.roomObject=true;addInteract(m,name,desc);
 },xhr=>{
  if(item){if(xhr.lengthComputable&&xhr.total>0)item.percent=Math.min(99,Math.round(xhr.loaded/xhr.total*100));else item.percent=Math.min(94,item.percent+2);renderLoading()}
 },err=>{
  console.error('Model yüklenemedi:',path,err);
  if(item){item.state='failed';item.percent=100;loadingUI.settled++;renderLoading()}
 });
}

const mat=(c,r=.8,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const M={floor:mat(0x343b3e),wall:mat(0x202b30),wood:mat(0x593f2b),dark:mat(0x171d20),gold:mat(0xb99a61,.35,.65),fabric:mat(0x35434a),paper:mat(0xd6c9a9),red:mat(0x783d38),skin:mat(0xc99b78),shirt:mat(0x263c50),coat:mat(0x333b40),glass:new THREE.MeshStandardMaterial({color:0x7eabb8,transparent:true,opacity:.38,roughness:.12})};
function box(name,pos,size,material,opts={}){const o=new THREE.Mesh(new THREE.BoxGeometry(...size),material);o.position.set(...pos);o.castShadow=true;o.receiveShadow=true;o.name=name;scene.add(o);return o}
function cyl(name,pos,r1,r2,h,material,segments=20){const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),material);o.position.set(...pos);o.castShadow=true;o.receiveShadow=true;o.name=name;scene.add(o);return o}
function sphere(name,pos,r,material){const o=new THREE.Mesh(new THREE.SphereGeometry(r,20,16),material);o.position.set(...pos);o.castShadow=true;o.name=name;scene.add(o);return o}
function addInteract(o,title,desc,kind='object',data={}){o.userData={interactive:true,title,desc,kind,...data};interactables.push(o);return o}
function clearScene(){for(const o of [...scene.children])if(o.userData?.roomObject)scene.remove(o);interactables=[]}
function roomBase(crime=false){
 const floor=box('Zemin',[0,-.16,0],[18,.3,15],crime?mat(0x4a4741):M.floor);floor.userData.roomObject=true;
 for(let x of [-9,9]){let w=box('Duvar',[x,3.2,0],[.25,6.5,15],crime?mat(0x3b3430):M.wall);w.userData.roomObject=true}
 for(let z of [-7.5,7.5]){let w=box('Duvar',[0,3.2,z],[18,.25,6.5],crime?mat(0x3b3430):M.wall);w.userData.roomObject=true}
 const ceiling=box('Tavan',[0,6.5,0],[18,.2,15],mat(0x171e22));ceiling.userData.roomObject=true;
}
function addDeskSet(){
 const desk=box('Çalışma masası',[0,1,-1.5],[3.8,.22,1.6],M.wood);addInteract(desk,'Dedektif masası','Masanda eski vaka dosyaları, notların ve çalışma araçların duruyor.','object');
 for(let x of [-1.65,1.65])for(let z of [-2.05,-.95])box('Masa ayağı',[x,.48,z],[.12,1,.12],M.dark);
 const lamp=cyl('Masa lambası',[-1.25,1.48,-1.4],.1,.14,.12,M.gold);addInteract(lamp,'Masa lambası','Lambanın tabanı hafifçe çizilmiş. Anahtarının yanında küçük bir parmak izi seçiliyor.');
 box('Lamba gövdesi',[-1.25,1.85,-1.4],[.07,.7,.07],M.gold);let shade=new THREE.Mesh(new THREE.ConeGeometry(.28,.3,20,1,true),M.gold);shade.position.set(-1.25,2.18,-1.4);shade.rotation.x=Math.PI;scene.add(shade);
 const book=box('Not defteri',[.15,1.16,-1.4],[.65,.05,.85],M.paper);book.rotation.y=-.12;addInteract(book,'Not defterin','Sayfalarında önceki soruşturmalardan aldığın notlar var. Yeni bulgular otomatik kaydedilecek.','notebook');
 const mug=cyl('Kahve fincanı',[1.3,1.34,-1.5],.16,.18,.28,mat(0xddd6c8));addInteract(mug,'Kahve fincanı','Kahven soğumuş. Bu gece uzun süreceğe benziyor.');
 const chair=cyl('Ofis koltuğu',[0,.55,.15],.55,.5,.18,M.fabric);addInteract(chair,'Ofis koltuğu','Yıpranmış deri koltuğun. Biraz dinlenmek için ideal.');
 box('Koltuk sırtlığı',[0,1.15,.52],[1.05,1.1,.18],M.fabric);
 const couch=box('Misafir koltuğu',[-5,.55,-2],[2.6,.7,1],mat(0x35434a));addInteract(couch,'Misafir koltuğu','Gelen ziyaretçileri burada ağırlıyorsun.');
 for(let x of [-5.9,-4.1])box('Koltuk ayağı',[x,.2,-2.3],[.12,.4,.12],M.dark);
 const shelf=box('Dosya dolabı',[6,1.4,-3],[1.4,2.8,.8],M.wood);addInteract(shelf,'Dosya dolabı','Eski soruşturma dosyalarıyla dolu. Çekmecelerden biri tam kapanmamış.');
 const plant=cyl('Saksı',[6,.35,2],.35,.27,.7,mat(0x5a4031));addInteract(plant,'Ofis bitkisi','Bitkinin yaprakları tozlanmış. Buraya uzun zamandır kimse dokunmamış.');
 for(let i=0;i<5;i++){let leaf=sphere('Yaprak',[6+Math.sin(i*1.25)*.3,1.05+Math.cos(i)*.2,2+Math.cos(i*1.25)*.3],.25,mat(0x3c684d));leaf.scale.set(1.5,.5,.7)}
 const clock=cyl('Duvar saati',[0,4.5,-7.25],.55,.55,.12,M.gold);clock.rotation.x=Math.PI/2;addInteract(clock,'Duvar saati','Saat 23:47’de durmuş. Pilinin bitmiş olması mümkün.');
 const exitDoor=box('Ofis kapısı',[7.8,1.5,0],[.2,3,2.2],mat(0x493528));addInteract(exitDoor,'Ofis kapısı','Soruşturmayı kabul ettin. Olay yerine gitmek için kapıdan çık.','exit');
}
function makePerson(name,role,pos,shirt=0x263c50,kind='suspect'){
 const group=new THREE.Group();group.position.set(...pos);scene.add(group);group.userData.roomObject=true;
 const body=new THREE.Mesh(new THREE.CapsuleGeometry(.34,.85,5,10),mat(shirt));body.position.y=1.15;body.castShadow=true;group.add(body);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.29,20,16),M.skin);head.position.y=1.95;head.castShadow=true;group.add(head);
 const hair=new THREE.Mesh(new THREE.SphereGeometry(.3,16,12,0,Math.PI*2,0,Math.PI*.55),mat(0x30241f));hair.position.set(0,2.08,0);group.add(hair);
 for(let x of [-.14,.14]){let leg=box('Pantolon',[x,.35,0],[.22,.75,.25],mat(0x20272d));leg.position.x=x;group.add(leg)}
 const badge=cyl('Rozet',[.22,1.45,.29],.055,.055,.025,M.gold,12);badge.rotation.x=Math.PI/2;group.add(badge);
 addInteract(body,name,`${name} ile konuşmak için tıkla. Kıyafetlerini ve davranışlarını da inceleyebilirsin.`,kind,{person:group,role});
 addInteract(head,`${name} • Yüz`,`Yüz ifadesi gergin. Gözlerini kaçırıyor.`, 'clue',{clue:`${name} yüz ifadesi`});
 suspects.push({name,role,group});
 return group;
}
function buildOffice(){
 clearScene();roomBase();addDeskSet();
 const models=[
  {path:'assets/models/office/Book Stack by Danni Bittman - 1WggoIFq8tx.glb',name:'Kitap yığını'},
  {path:'assets/models/office/Watch by Poly by Google - 5MFJqeBgWBn.glb',name:'Cep saati'},
  {path:'assets/models/office/Hour Glass by Poly by Google - 0nA658LJlU7.glb',name:'Kum saati'}
 ];
 beginModelLoading(models);
 loadTrackedModel(models[0].path,[-.2,1.2,-1.35],.35,'Kitap yığını','Kitapların arasında eski bir gazete kupürü var.');
 loadTrackedModel(models[1].path,[.9,1.35,-1.3],.28,'Cep saati','Saatin camında ince bir çatlak var.');
 loadTrackedModel(models[2].path,[1.65,1.4,-1.3],.28,'Kum saati','Kum neredeyse tükenmiş.');
}
function buildCrime(){
 clearScene();suspects=[];roomBase(true);
 // scene furniture
 let table=box('Salon masası',[0,.8,-1],[3,.16,1.4],mat(0x513b2b));addInteract(table,'Salon masası','Masanın üzerinde yarım kalmış bir içecek ve dağılmış evraklar var. Evrakların arasında farklı bir el yazısı dikkat çekiyor.','clue',{clue:'Dağınık evraklar'});
 let lamp=cyl('Ayaklı lamba',[-3,1.4,-2],.16,.2,2.8,M.gold);addInteract(lamp,'Ayaklı lamba','Lambanın gövdesinde koyu renkli bir kumaş lifi takılı kalmış.','clue',{clue:'Koyu renk kumaş lifi'});
 box('Lamba başlığı',[-3,2.9,-2],[.6,.25,.6],M.gold);
 let cabinet=box('Vitrin dolabı',[5,1.5,-2],[1.6,3,.65],M.wood);addInteract(cabinet,'Vitrin dolabı','Dolabın kapağı aralık. İçerideki toz tabakasında yeni bir el izi var.','clue',{clue:'Vitrindeki taze el izi'});
 let door=box('Arka kapı',[0,1.5,-7.32],[2.1,3,.18],mat(0x3a2921));addInteract(door,'Arka kapı','Kapı kilitli değil. Kapı kolunda silinmiş gibi duran izler var.','clue',{clue:'Kapı kolundaki silik iz'});
 let rug=box('Halı',[0,.01,2],[5,.06,3],mat(0x6b5141));addInteract(rug,'Salon halısı','Halıda ayakkabı tabanına benzeyen silik bir iz görüyorsun.','clue',{clue:'Halıdaki ayakkabı izi'});
 let body=box('Yerdeki dosya',[1,.15,2.5],[.5,.08,.7],M.paper);addInteract(body,'Yerdeki dosya','Dosyanın içinde kurbanın son gününe ait bir not var: “Saat 22.00 — konuşmamız gerek.”','clue',{clue:'Kurbanın son notu'});
 for(let i=0;i<3;i++){let chair=box('Sandalye',[i*2-2,.5,1],[.7,1,.7],M.fabric);addInteract(chair,'Sandalye','Sandalyenin kumaşında küçük bir yırtık var.','clue',{clue:'Yırtık kumaş parçası'})}
 makePerson('Komiser Demir','POLİS',[0,0,-4.8],0x253c50,'police');
 makePerson('Mert Kaya','ŞÜPHELİ',[-3,0,3],0x26333c);
 makePerson('Selin Aras','ŞÜPHELİ',[0,0,3],0x6c3940);
 makePerson('Cem Yıldız','ŞÜPHELİ',[3,0,3],0x474b36);
}
function resize(){let w=viewport.clientWidth,h=viewport.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h)}
window.addEventListener('resize',resize);resize();
function cameraUpdate(){let r=room==='office'?10:12;camera.position.set(cameraTarget.x+Math.sin(yaw)*r, cameraTarget.y+3+pitch*5, cameraTarget.z+Math.cos(yaw)*r);camera.lookAt(cameraTarget)}
function animate(){requestAnimationFrame(animate);cameraUpdate();renderer.render(scene,camera)}animate();
function toast(t){let el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2400)}
function updateObjective(t){$('#objectiveText').textContent=t}
function addClue(c){if(clues.includes(c))return toast('Bu kanıt zaten defterinde.');clues.push(c);notes.push(`Kanıt: ${c}`);toast(`Kanıt deftere eklendi: ${c}`);renderPanel('evidence')}
function showInspect(o){activeObj=o;let d=o.userData;$('#inspectTitle').textContent=d.title;$('#inspectText').textContent=d.desc;$('#inspectCard').classList.add('show');$('#collectEvidence').style.display=d.clue?'block':'none'}
function openDialogue(name,role,text,choices){$('#speakerName').textContent=name;$('#speakerRole').textContent=role;$('#dialogueText').textContent=text;let c=$('#dialogueChoices');c.innerHTML='';choices.forEach(ch=>{let b=document.createElement('button');b.className='choice';b.textContent=ch.label;b.onclick=()=>ch.action();c.append(b)});$('#dialogue').classList.add('show')}
function talkTo(d){
 if(d.role==='POLİS')openDialogue(d.title,'POLİS MEMURU','Komiser Demir: “Bu gece eski Aras Malikânesi’nde bir olay yaşandı. Olayın sıradan olmadığını düşünüyoruz. Olay yerini inceleyip bize yardım eder misin?”',[{label:'Elbette. Dosyayı kabul ediyorum.',action:()=>{caseAccepted=true;$('#dialogue').classList.remove('show');toast('Soruşturma dosyası açıldı.');updateObjective('Ofisten çık ve olay yerine git');$('#introCard').style.display='none';}} ,{label:'Önce olay hakkında biraz daha bilgi ver.',action:()=>openDialogue('Komiser Demir','POLİS MEMURU','Kurban, malikânenin sahibi Orhan Aras. Evde üç kişi bulunuyordu. Her birinin anlattığı hikâyede boşluklar var.',[{label:'Anladım. Olay yerine gidelim.',action:()=>{caseAccepted=true;$('#dialogue').classList.remove('show');$('#introCard').style.display='none';updateObjective('Ofisten çık ve olay yerine git')}} ,{label:'Şimdilik bekle.',action:()=>$('#dialogue').classList.remove('show')}])}]);
 else if(d.kind==='suspect')askSuspect(d.title);
}
function askSuspect(name){
 const db={
 'Mert Kaya':['“Ben kurbanın iş ortağıydım. O gece saat 21.30 gibi ayrıldım.”','Neden bu kadar erken ayrıldınız?','Kurbanla aranız nasıldı?','O gece ne giyiyordunuz?'],
 'Selin Aras':['“Orhan benim amcamdı. O gece evdeydim ama tartışma seslerini duymadım.”','O gece nerede bulunuyordunuz?','Amcanızla ilişkiniz nasıldı?','Kıyafetinizdeki leke nedir?'],
 'Cem Yıldız':['“Ben malikânenin görevlisiyim. Saat 22.00’den sonra arka bahçedeydim.”','Arka bahçede ne yapıyordunuz?','Arka kapıyı kim kullanır?','Ayakkabılarınızı inceleyebilir miyim?']
 };
 const entry=db[name]||['“O geceyi hatırlamak istemiyorum.”','Olayı anlat.','Kurbanı tanıyor muydunuz?','Başka bir şey biliyor musunuz?'];
 const responses=[
 ['Toplantı uzadı. Çıkarken kimseyi görmedim.','Son zamanlarda para yüzünden anlaşmazlık yaşıyorduk.','Koyu renk bir ceket giymiştim.'],
 ['Salonun yakınındaydım. Sonra odama çıktım.','Bazen anlaşamazdık ama ona zarar vermedim.','Üzerime kahve döküldü, o yüzden değiştirdim.'],
 ['Bahçe kapısının kilidini kontrol ediyordum.','Arka kapının anahtarı bende ve komiserde bulunur.','İş ayakkabılarımı giyiyordum.']
 ];let idx=['Mert Kaya','Selin Aras','Cem Yıldız'].indexOf(name);if(idx<0)idx=0;
 const choices=entry.slice(1).map((q,i)=>({
  label:q,
  action:()=>{
   const response=responses[idx][i];
   notes.push(`${name} ifadesi: ${response}`);
   asked[name]=(asked[name]||0)+1;
   openDialogue(name,'ŞÜPHELİ İFADESİ',response,[
    {label:'Başka bir soru sor.',action:()=>askSuspect(name)},
    {label:'İfadeyi not et ve ayrıl.',action:()=>{$('#dialogue').classList.remove('show');toast('İfade dedektif defterine kaydedildi.')}}
   ]);
  }
 }));
 choices.push({label:'Konuşmayı bitir.',action:()=>$('#dialogue').classList.remove('show')});
 openDialogue(name,'ŞÜPHELİ İFADESİ',entry[0],choices);
}
function renderPanel(which){
 const p=$('#sidePanel'),content=$('#panelContent');p.classList.add('open');document.querySelectorAll('.tool').forEach(b=>b.classList.toggle('active',b.dataset.panel===which));
 const headings={case:'Vaka Dosyası',notebook:'Dedektif Defteri',evidence:'Toplanan Kanıtlar',suspects:'Şüpheli Listesi'};$('#panelHeading').textContent=headings[which];content.innerHTML='';
 const entry=(tag,title,desc)=>{let d=document.createElement('div');d.className='panel-entry';d.innerHTML=`<span class="tag">${tag}</span><b>${title}</b><p>${desc}</p>`;content.append(d)};
 if(which==='case'){entry('DOSYA #001','Gece Yarısı Vakası','Orhan Aras, Aras Malikânesi’nde ölü bulundu. Ölümün gerçekleştiği zaman ve olayın koşulları henüz net değil.');entry('GÖREV','Olay yerini incele','Mekândaki her nesneyi kontrol et. Şüphelilerle konuş ve ifadelerindeki tutarsızlıkları bul.');entry('İLERLEME',`${clues.length} kanıt / ${notes.length} not`,'Bulduğun her ayrıntı soruşturmanın seyrini değiştirebilir.');}
 if(which==='notebook'){if(!notes.length)entry('BOŞ','Henüz not yok','İncelediğin nesneler ve aldığın ifadeler burada görünecek.');notes.forEach((n,i)=>entry(`NOT ${String(i+1).padStart(2,'0')}`,n,'Soruşturma sırasında kaydedildi.'))}
 if(which==='evidence'){if(!clues.length)entry('BOŞ','Henüz kanıt yok','Olay yerindeki nesneleri inceleyerek kanıt topla.');clues.forEach((c,i)=>entry(`KANIT ${i+1}`,c,'Kanıt dosyaya eklendi.'))}
 if(which==='suspects'){[['Mert Kaya','İş ortağı','Koyu renk ceket giydiğini söylüyor.'],['Selin Aras','Yeğen','Kıyafetini değiştirdiğini belirtiyor.'],['Cem Yıldız','Malikâne görevlisi','Arka bahçede olduğunu söylüyor.']].forEach(s=>entry('ŞÜPHELİ',s[0],s[1]+' — '+s[2]));}
}
document.querySelectorAll('.tool').forEach(b=>b.onclick=()=>renderPanel(b.dataset.panel));$('#panelClose').onclick=()=>$('#sidePanel').classList.remove('open');
$('#acceptCase').onclick=()=>{if(!caseAccepted){let police=interactables.find(o=>o.userData.title==='Komiser Demir');if(police)talkTo(police.userData);else {caseAccepted=true;$('#introCard').style.display='none'}}};
$('#closeDialogue').onclick=()=>$('#dialogue').classList.remove('show');$('#inspectClose').onclick=()=>$('#inspectCard').classList.remove('show');
$('#collectEvidence').onclick=()=>{if(activeObj?.userData.clue)addClue(activeObj.userData.clue);$('#inspectCard').classList.remove('show')};
function goCrime(){room='crime';$('#locationName').textContent='ARAS MALİKÂNESİ • OLAY YERİ';buildCrime();cameraTarget.set(0,1,0);yaw=0;$('#introCard').style.display='none';$('#dialogue').classList.remove('show');updateObjective('Olay yerini incele ve kanıtları topla');toast('Olay yerine geldin. Her ayrıntıya dikkat et.');}
$('#acceptCase').addEventListener('dblclick',()=>{if(caseAccepted)goCrime()});
function onClick(e){if(drag)return;const rect=renderer.domElement.getBoundingClientRect();pointer.x=((e.clientX-rect.left)/rect.width)*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(interactables,true);if(!hits.length){if(room==='office'&&caseAccepted&&e.clientX>innerWidth*.72)goCrime();return}
 let obj=hits[0].object;while(obj&&!obj.userData.interactive)obj=obj.parent;if(!obj)return;let d=obj.userData;if(d.kind==='exit'){if(caseAccepted)goCrime();else toast('Önce polislerin teklifini kabul et.');return}if(d.kind==='suspect'||d.kind==='police')talkTo(d);else showInspect(d)}
renderer.domElement.addEventListener('click',onClick);
renderer.domElement.addEventListener('pointerdown',e=>{drag=true;lastX=e.clientX;lastY=e.clientY});window.addEventListener('pointerup',()=>drag=false);window.addEventListener('pointermove',e=>{if(!drag)return;let dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;yaw-=dx*.005;pitch=Math.max(-.2,Math.min(.65,pitch+dy*.003))});
window.addEventListener('keydown',e=>{let step=.3;if(e.key.toLowerCase()==='a')cameraTarget.x-=step;if(e.key.toLowerCase()==='d')cameraTarget.x+=step;if(e.key.toLowerCase()==='w')cameraTarget.z-=step;if(e.key.toLowerCase()==='s')cameraTarget.z+=step;if(e.key==='Escape'){$('#dialogue').classList.remove('show');$('#inspectCard').classList.remove('show');$('#sidePanel').classList.remove('open')}});
buildOffice();
$('#introCard').style.display='block';
updateObjective('Kapı çaldı. Polis memuruyla konuş.');
// Start with the officer at the office entrance.
makePerson('Komiser Demir','POLİS',[0,0,-5.6],0x253c50,'police');
