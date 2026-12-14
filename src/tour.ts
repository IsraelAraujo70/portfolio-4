import type {Destination, Plan} from '../server/protocol'
import type {mountLake} from './lake'
import './tour.css'

const stops = [
  {name:'Anabasis',title:'One payment.',end:'Two refunds?',story:'Two workers check the same order. Both think it’s unpaid. Let’s see which sequences turn a $100 refund into $200.',action:'Find the bug',x:.16,y:.48},
  {name:'Hail',title:'Both hands',end:'on the book.',story:'Imagine holding a rare comic while entering it into inventory. Israel built a browser that fills in the form as you speak.',action:'Follow a voice command',x:.375,y:.34},
  {name:'Computer Use',title:'Two windows.',end:'One keyboard.',story:'How do you keep typing while an agent uses another app? Israel built a way to send input to a Mac window in the background.',action:'Inspect the benchmark',x:.59,y:.56},
  {name:'InsiderXL',title:'A bid in',end:'under a second.',story:'Text bids took 21.6 seconds to get a reply. Separating the queues brought the median down to 0.69 seconds in a staging load test.',action:'Compare the runs',x:.83,y:.43},
] as const

export function mountTour(header:HTMLElement,lake:ReturnType<typeof mountLake>,openStep:(target:Destination, caption:string)=>void,onEnd:()=>void) {
  const intro=header.querySelector<HTMLElement>('.intro')!
  const panel=header.querySelector<HTMLElement>('#itinerary')!
  const start=header.querySelector<HTMLButtonElement>('#tour')!
  const route=document.createElement('div')
  route.className='route'
  route.setAttribute('role','group')
  route.setAttribute('aria-label','Lake tour stops')
  route.hidden=true
  header.querySelector('.caption')!.before(route)
  panel.innerHTML=`
    <div class="tour-head">
      <span class="eyebrow" id="stop-name"></span>
      <button class="exit" aria-label="End tour" title="End tour (Esc)">×</button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <h2><span></span> <i></i></h2>
      <p></p>
    </div>
    <div class="actions">
      <button class="cta" aria-haspopup="dialog"></button>
      <button id="previous" aria-label="Previous stop" title="Previous stop">←</button>
      <button id="next"></button>
    </div>`
  const next=panel.querySelector<HTMLButtonElement>('#next')!
  const prev=panel.querySelector<HTMLButtonElement>('#previous')!
  const detail=panel.querySelector<HTMLButtonElement>('.cta')!
  const back=panel.querySelector<HTMLButtonElement>('.exit')!
  const stopName=panel.querySelector<HTMLElement>('#stop-name')!
  const beacons=stops.map((stop,i)=>{
    const marker=document.createElement('button')
    marker.textContent='0'+(i+1)
    marker.style.left=stop.x*100+'%'
    marker.style.top=stop.y*100+'%'
    marker.setAttribute('aria-label',marker.textContent+' · Visit '+stop.name)
    marker.onclick=()=>visit(i)
    route.append(marker)
    return marker
  })
  const targets:Destination[]=['refund','hail','terra','latency']
  const boat=header.querySelector<HTMLButtonElement>('.boat')!
  let lines:Plan['steps']=[]
  let index=-1
  function visit(i:number){
    const first=index===-1
    const stop=stops[i]
    if(!stop){end();return}
    index=i
    header.classList.add('sailed','touring')
    intro.hidden=true
    panel.hidden=false
    route.hidden=false
    stopName.textContent='0'+(i+1)+' / 04   ·   '+stop.name
    panel.querySelector('p')!.textContent=stop.story
    boat.setAttribute('aria-label','Open '+stop.name+' with Pingo')
    panel.querySelector('h2 span')!.textContent=stop.title
    panel.querySelector('h2 i')!.textContent=stop.end

    detail.textContent=stop.action+' ↗'
    detail.onclick=()=>openStep(targets[i], lines.find(s=>s.target===targets[i])?.caption??stop.story)
    prev.disabled=i===0
    next.textContent=i===stops.length-1?'Finish ✓':'Next →'
    for(const [j,b] of beacons.entries())b.setAttribute('aria-current',j===i?'step':'false')
    lake.sail(stop)
    if(first){
      header.scrollIntoView({block:'start'})
      detail.focus({preventScroll:true})
    }
    if(document.activeElement===document.body||route.contains(document.activeElement))detail.focus({preventScroll:true})
  }
  function end(){
    if(index===-1)return
    index=-1
    onEnd()
    boat.setAttribute('aria-label','Meet Pingo, the lake guide')
    intro.hidden=false
    header.classList.remove('touring')
    route.hidden=true
    panel.hidden=true
    lake.sail({x:.52,y:.41})
    start.focus({preventScroll:true})
  }
  next.onclick=()=>visit(index+1)
  prev.onclick=()=>visit(index-1)

  back.onclick=end
  document.addEventListener('keydown',event=>{
    if(index<0||document.querySelector('dialog[open]')||event.target instanceof HTMLInputElement||event.ctrlKey||event.metaKey||event.altKey)return
    if(event.key==='Escape')end()
    if(event.key==='ArrowRight')visit(index+1)
    if(event.key==='ArrowLeft'&&index>0)visit(index-1)
  })
  return {
    start:()=>{lines=[];visit(0)},end,
    setCaptions:(steps:Plan['steps'])=>{lines=steps},
    get current(){return targets[index]??null},
    get active(){return index>=0},
    get index(){return index},
    total:stops.length,
    get next(){return stops[index+1]?.name??null},
    // Move along the route and open that stop's project, staying in the tour.
    travel:(delta:number)=>{visit(index+delta);if(index>=0)detail.click()},
    openStop:()=>detail.click()
  }
}
