const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../analytics.js'),'utf8');
function simulate(initial){
  let value=initial,panel;
  const scripts=[],button={textContent:'Analytics preferences',addEventListener(_,cb){this.click=cb}};
  const document={createElement(tag){const node={style:{},setAttribute(){},addEventListener(_,cb){this.click=cb},showModal(){this.open=true},close(){this.open=false}};if(tag==='dialog')panel=node;return node},getElementById(){return button},body:{append(){}},head:{append(node){scripts.push(node)}},addEventListener(){}};
  const window={addEventListener(){}};
  vm.runInNewContext(source,{window,document,location:{origin:'https://bizhunt.app',pathname:'/',search:'',hash:'',reload(){}},localStorage:{getItem(k){return k.endsWith('v2')?value:null},setItem(_,v){value=v}}});
  return {panel,button,scripts,get value(){return value},choose(v){panel.click({target:{closest(){return {dataset:{choice:v}}}}})}};
}
test('public site asks once and offers a discreet Privacy settings control',()=>{
  for(const choice of ['yes','no']){
    const t=simulate(null);assert.equal(t.button.textContent,'Privacy settings');assert.equal(t.panel.open,true);assert.match(t.panel.innerHTML,/flex-direction:column;align-items:center/);assert.equal(t.scripts.length,0);
    t.choose(choice);assert.equal(t.value,choice);assert.equal(t.panel.open,false);assert.equal(t.scripts.length,choice==='yes'?1:0);
    const next=simulate(choice);assert.equal(!!next.panel.open,false);next.button.click();assert.equal(next.panel.open,true);
  }
});
