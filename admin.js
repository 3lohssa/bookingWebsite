let token='',bookings=[];
const $=id=>document.getElementById(id);
function element(tag,text,parent){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
async function load(){
  $('message').textContent='Loading…';
  try{const response=await fetch('/api/admin/bookings',{headers:{Authorization:'Bearer '+token}});const data=await response.json();if(!response.ok)throw Error(data.error);bookings=data.bookings;$('login').hidden=true;$('actions').hidden=false;$('password').value='';$('bookings').replaceChildren();
    for(const b of bookings){const card=element('article','',$('bookings'));element('h2',b.name,card);element('small',`Pending · ${new Date(b.createdAt).toLocaleString('en-US')}`,card);element('p',`${b.method}: ${b.contact}`,card);const list=element('ul','',card);for(const date of b.dates){element('li',`${date}\nFood: ${b.plans[date].food}\nActivity: ${b.plans[date].activity}`,list).style.whiteSpace='pre-wrap'}if(b.note)element('p','Note: '+b.note,card);element('small','Reference: '+b.id,card)}
    $('message').textContent=bookings.length+' invitation(s).';
  }catch(error){$('message').textContent=error.message}
}
$('login').onsubmit=e=>{e.preventDefault();token=$('password').value;load()};$('refresh').onclick=load;
$('logout').onclick=()=>{token='';bookings=[];$('bookings').replaceChildren();$('login').hidden=false;$('actions').hidden=true;$('message').textContent='Locked.'};
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(bookings,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='invitations-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
