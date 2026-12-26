const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function element(tag) {
  return { tag, textContent:'', children:[], handlers:{}, append(child){this.children.push(child);}, replaceChildren(){this.children=[];}, addEventListener(event,fn){this.handlers[event]=fn;}, querySelectorAll(type){return this.children.flatMap(child => (child.tag===type?[child]:[]).concat(child.querySelectorAll(type)));} };
}

test('opted-in member without a Join UID is shown and approved by email', async function () {
  const status=element('p'), results=element('div'), load=element('button'), all=element('button');
  const root={querySelector:selector=>({'[data-feature-testers-status]':status,'[data-feature-testers-results]':results,'[data-load-feature-testers]':load,'[data-approve-all-feature-testers]':all}[selector])};
  const requests=[];
  const document={querySelector:()=>root,createElement:element};
  const fetch=async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>url.includes('/members?')?{total:1,hasMore:false,results:[{name:'Member',email:'member@example.org',betaTester:true,previewApproved:false,identityUserId:''}]}:{message:'Approved'}};};
  vm.runInNewContext(fs.readFileSync('src/assets/js/admin-feature-testers.js','utf8'),{document,fetch,window:{ipaceGetIdentityToken:async()=> 'token'}});
  await load.handlers.click();
  assert.equal(results.children[0].children[1].textContent,'member@example.org');
  assert.equal(all.textContent,'Approve all 1 pending testers');
  assert.equal(results.querySelectorAll('button').length,1);
  results.querySelectorAll('button')[0].handlers.click();
  await new Promise(setImmediate);
  assert.deepEqual(JSON.parse(requests[1].options.body),{uid:'',email:'member@example.org',approved:true});
  assert.match(status.textContent,/1 approved, 0 held for review/);
  assert.equal(all.hidden,true);
});
