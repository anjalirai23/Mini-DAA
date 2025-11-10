/* ---------- Utilities & State ---------- */
const barsEl = document.getElementById('bars');
const algorithmSel = document.getElementById('algorithm');
const sizeSlider = document.getElementById('size');
const speedSlider = document.getElementById('speed');
const randomBtn = document.getElementById('randomBtn');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const stepBtn = document.getElementById('stepBtn');
const resetBtn = document.getElementById('resetBtn');

let array = [];
let generator = null;
let running = false;
let paused = false;
let stepMode = false;

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
function createRandomArray(n){ const arr=[]; for(let i=0;i<n;i++) arr.push(Math.floor(Math.random()*100)+3); return arr; }

/* ---------- Rendering ---------- */
function renderArray(arr, highlights={compare:[],swap:[],sorted:new Set()}){
  barsEl.innerHTML='';
  const max = Math.max(...arr);
  arr.forEach((val,i)=>{
    const bar = document.createElement('div');
    bar.className='bar';
    bar.style.height = (val/max*100)+'%';
    bar.style.flexBasis = `calc(${100/arr.length}% - var(--bar-gap))`;
    bar.textContent = arr.length <= 50 ? val : '';

    if(highlights.sorted && highlights.sorted.has(i)) bar.style.background = 'linear-gradient(180deg, rgba(189, 49, 49, 0.91), rgba(189, 41, 41, 0.9))';
    else if(highlights.swap && highlights.swap.includes(i)) bar.style.background = 'linear-gradient(180deg,var(--good), rgba(16,185,129,0.3))';
    else if(highlights.compare && highlights.compare.includes(i)) bar.style.background = 'linear-gradient(180deg,var(--accent), rgba(79,70,229,0.12))';
    else bar.style.background = 'linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(255, 255, 255, 0.15))';

    barsEl.appendChild(bar);
  });
}

/* ---------- Sorting Algorithms (as generators) ---------- */
function* selectionSort(a){
  const n=a.length;
  for(let i=0;i<n-1;i++){
    let min=i;
    for(let j=i+1;j<n;j++){
      yield {type:'compare',i:min,j};
      if(a[j]<a[min]) min=j;
    }
    if(min!==i){
      const tmp=a[i]; a[i]=a[min]; a[min]=tmp;
      yield {type:'swap',i,j:min};
    }
    yield {type:'markSorted',index:i};
  }
  yield {type:'markSorted',index:n-1};
}

function* bubbleSort(a){
  const n=a.length;
  for(let i=0;i<n;i++){
    let swapped=false;
    for(let j=0;j<n-i-1;j++){
      yield {type:'compare',i:j,j:j+1};
      if(a[j]>a[j+1]){
        const t=a[j]; a[j]=a[j+1]; a[j+1]=t; swapped=true;
        yield {type:'swap',i:j,j:j+1};
      }
    }
    yield {type:'markSorted',index:n-1-i};
    if(!swapped) break;
  }
  for(let k=0;k<n;k++) yield {type:'markSorted',index:k};
}

function* insertionSort(a){
  const n=a.length;
  for(let i=1;i<n;i++){
    let key=a[i]; let j=i-1;
    while(j>=0){
      yield {type:'compare',i:j,j:i};
      if(a[j]>key){ a[j+1]=a[j]; yield {type:'set',index:j+1,value:a[j]}; j--; }
      else break;
    }
    a[j+1]=key; yield {type:'set',index:j+1,value:key};
    yield {type:'markSortedRange',from:0,to:i};
  }
  for(let k=0;k<n;k++) yield {type:'markSorted',index:k};
}

function* mergeSort(a){
  const n=a.length;
  function* merge(l,r){
    if(r-l<=1) return;
    const m=Math.floor((l+r)/2);
    yield* merge(l,m);
    yield* merge(m,r);
    let i=l, j=m, tmp=[];
    while(i<m && j<r){ yield {type:'compare',i,j}; if(a[i]<=a[j]) tmp.push(a[i++]); else tmp.push(a[j++]); }
    while(i<m) tmp.push(a[i++]);
    while(j<r) tmp.push(a[j++]);
    for(let k=0;k<tmp.length;k++){ a[l+k]=tmp[k]; yield {type:'set',index:l+k,value:tmp[k]}; }
  }
  yield* merge(0,n);
  for(let i=0;i<n;i++) yield {type:'markSorted',index:i};
}

function* quickSort(a){
  function* part(l,r){
    if(l>=r) return;
    const pivot=a[r]; let i=l;
    for(let j=l;j<r;j++){
      yield {type:'compare',i:j,j:r};
      if(a[j]<pivot){ const tmp=a[i]; a[i]=a[j]; a[j]=tmp; yield {type:'swap',i:i,j:j}; i++; }
    }
    const tmp=a[i]; a[i]=a[r]; a[r]=tmp; yield {type:'swap',i:i,j:r};
    yield* part(l,i-1);
    yield* part(i+1,r);
  }
  yield* part(0,a.length-1);
  for(let i=0;i<a.length;i++) yield {type:'markSorted',index:i};
}

function* heapSort(a){
  const n=a.length;
  function* heapify(n, i){
    let largest=i; const l=2*i+1; const r=2*i+2;
    if(l<n){ yield {type:'compare',i:l,j:largest}; if(a[l]>a[largest]) largest=l; }
    if(r<n){ yield {type:'compare',i:r,j:largest}; if(a[r]>a[largest]) largest=r; }
    if(largest!==i){ const tmp=a[i]; a[i]=a[largest]; a[largest]=tmp; yield {type:'swap',i:i,j:largest}; yield* heapify(n,largest); }
  }
  for(let i=Math.floor(n/2)-1;i>=0;i--) yield* heapify(n,i);
  for(let i=n-1;i>0;i--){ const tmp=a[0]; a[0]=a[i]; a[i]=tmp; yield {type:'swap',i:0,j:i}; yield {type:'markSorted',index:i}; yield* heapify(i,0); }
  yield {type:'markSorted',index:0};
}

/* ---------- Controller ---------- */
async function runGenerator(gen){
  running=true; paused=false; stepMode=false;
  const sortedSet = new Set();
  for(;;){
    if(!running) break;
    if(paused) await sleep(50);
    if(paused) continue;
    const res = gen.next();
    if(res.done) break;
    const action = res.value;
    const highlights = {compare:[], swap:[], sorted: new Set(sortedSet)};
    if(action.type==='compare') highlights.compare=[action.i, action.j];
    else if(action.type==='swap'){ highlights.swap=[action.i, action.j]; [array[action.i], array[action.j]] = [array[action.j], array[action.i]]; }
    else if(action.type==='set'){ highlights.swap=[action.index]; array[action.index]=action.value; }
    else if(action.type==='markSorted'){ sortedSet.add(action.index); highlights.sorted = new Set(sortedSet); }
    else if(action.type==='markSortedRange'){ for(let k=action.from;k<=action.to;k++) sortedSet.add(k); highlights.sorted = new Set(sortedSet); }
    renderArray(array, highlights);

    const speed = parseInt(speedSlider.value,10);
    const delay = Math.max(2, Math.round(900 - (speed/200)*880));
    if(stepMode){ paused=true; stepMode=false; }
    if(!paused) await sleep(delay);
  }
  running=false;
}

/* ---------- UI Events ---------- */
function prepareAndRender(){
  const n = parseInt(sizeSlider.value,10);
  array = createRandomArray(n);
  renderArray(array);
}

randomBtn.addEventListener('click', ()=>{ if(running) return; prepareAndRender(); });
sizeSlider.addEventListener('input', ()=>{ if(running) return; prepareAndRender(); });

startBtn.addEventListener('click', ()=>{
  if(running && paused){ paused=false; return; }
  if(running) return;
  const alg = algorithmSel.value;
  const arrCopy = array.slice();
  switch(alg){
    case 'Selection Sort': generator = selectionSort(arrCopy); break;
    case 'Bubble Sort': generator = bubbleSort(arrCopy); break;
    case 'Insertion Sort': generator = insertionSort(arrCopy); break;
    case 'Merge Sort': generator = mergeSort(arrCopy); break;
    case 'Quick Sort': generator = quickSort(arrCopy); break;
    case 'Heap Sort': generator = heapSort(arrCopy); break;
  }
  runGenerator(generator);
});

pauseBtn.addEventListener('click', ()=>{ if(!running) return; paused=!paused; });

stepBtn.addEventListener('click', ()=>{
  if(!running){
    const alg = algorithmSel.value;
    const arrCopy = array.slice();
    switch(alg){
      case 'Selection Sort': generator = selectionSort(arrCopy); break;
      case 'Bubble Sort': generator = bubbleSort(arrCopy); break;
      case 'Insertion Sort': generator = insertionSort(arrCopy); break;
      case 'Merge Sort': generator = mergeSort(arrCopy); break;
      case 'Quick Sort': generator = quickSort(arrCopy); break;
      case 'Heap Sort': generator = heapSort(arrCopy); break;
    }
    running=true; paused=true; stepMode=true; runGenerator(generator);
    return;
  }
  if(paused){ paused=false; stepMode=true; } else { stepMode=true; paused=false; }
});

resetBtn.addEventListener('click', ()=>{ running=false; paused=false; generator=null; prepareAndRender(); });

prepareAndRender();
window.addEventListener('keydown',(e)=>{
  if(e.key===' ') { e.preventDefault(); if(running) paused=!paused; }
  if(e.key==='r') { if(!running) prepareAndRender(); }
});