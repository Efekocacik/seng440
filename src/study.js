/* A study belongs to one saved journey. Rewinds retain the history of attempts. */
var Study = (function () {
  'use strict';
  const questions = [
    'How would you decide which risk to test first?',
    'Which records would let another tester reproduce a trial?',
    'How would you check that a plan was actually followed?',
    'How would you respond if a high-risk trial was blocked?',
    'How would you choose inputs for a rule with a limit?',
    'How would you check that trial conditions represent real use?',
    'Which evidence would you request before closing a reported fault?',
    'How would you check whether a process improvement lasted across releases?'
  ];
  const popup = document.createElement('dialog');
  popup.className = 'study panel';
  popup.setAttribute('aria-labelledby','study-heading');
  document.body.append(popup);
  function add(tag,text,root=popup) {
    const node = document.createElement(tag);
    node.textContent = text;
    root.append(node);
    return node;
  }
  function button(label,fn,primary=false) {
    const b = add('button',label);
    b.className='btn'+(primary?' primary':'');
    b.onclick=fn;
    return b;
  }
  function show(label,title) {
    popup.replaceChildren();
    add('small',label).className='kicker';
    const h=add('h2',title);
    h.id='study-heading';
    h.tabIndex=-1;
    if (!popup.open) popup.showModal();
    popup.scrollTop=0;
    h.focus();
  }
  function choose(title,options,initial) {
    const label=add('label',title);
    const field=add('select','',label);
    add('option','Choose…',field).value='';
    for (const [key,value] of Object.entries(options)) add('option',value,field).value=key;
    field.value=initial||'';
    field.required=true;
    return field;
  }
  function reference(root,goal){
    root.replaceChildren();
    if(!goal)return;
    const area=MODEL[goal.slice(0,3)];
    const details=add('details','',root);
    add('summary',area.unit+' · '+goal+' · '+GOALS[goal],details);
    add('p',area.purpose,details);
    for(const [code,[title,page]] of Object.entries(area.goals[goal]))
      add('p',code+' · '+title+' (p. '+page+')',details);
    add('small','TMMi Framework v2.0 • © 2026 TMMi Foundation',details);
  }
  function library(){
    show('SENG 440 / Managed','Level 2 field guide');
    add('p','Open an area, then a goal to see its practices and source pages.');
    for(const unit of ['K1','K2','K3']){
      add('h3',unit+' · '+{K1:'Policy and institutionalization',K2:'Planning and monitoring',K3:'Design, execution and environment'}[unit]);
      for(const [id,area] of Object.entries(MODEL)){
        if(area.unit!==unit)continue;
        const group=add('details','');
        add('summary',id+'  '+GOALS[id+' G1'].split(' · ')[0]+'  /  p. '+area.page,group);
        add('p',area.purpose,group);
        for(const goal of Object.keys(area.goals))reference(add('div','',group),goal);
      }
    }
    add('p','TMMi Framework v2.0 • © 2026 TMMi Foundation, pp. 27–71');
    button('Close',()=>popup.close(),true);popup.oncancel=null;
  }
  function check(data,phase,save,done) {
    const before=phase==='pre';
    show('SENG 440  /  TMMi Level 2',before?'Before the journey':'After the journey');
    add('p',before?'Choose a test goal, plan trials and defend a decision with results. First, record what you already know.':'Answer independently, then compare your reasoning with your first attempt.');
    if(before){
      add('p','For software engineering students with basic testing knowledge. Allow 30–45 minutes for individual play. Compare inputs, select goals and justify a decision with a trial record.');
      if(TEAM.case)add('p',TEAM.case);
    }
    add('p','Optional practice • 8 short answers • No names or personal information. Responses stay in this browser unless you export them.');
    const answers=data[phase] ||= [];
    questions.forEach((q,i)=>{
      const f=add('textarea','',add('label',(i+1)+'. '+q));
      f.rows=2;
      f.maxLength=450;
      f.value=answers[i]||'';
      f.oninput=()=>{answers[i]=f.value;save();};
    });
    button(before?'Enter the world':'Compare answers',()=>{
      if (!before) data.finished ||= Date.now();
      save(); popup.close();done();
    },true);
    button(before?'Skip to story':'Close',()=>{popup.close();if(before)done();});
    popup.oncancel=()=>{if(before)done();};
  }
  const modes={pair:'Controlled pair • vary one input',spread:'Range check • three distinct values'};
  function plan(test,id,it,save,start,data) {
    const old=it.plan||{};
    const basis=TEAM.reviews[id+'Plan'];
    show('TMMi Level 2  /  Plan',test.object);
    add('p',test.promise);
    if(basis.evidence) add('p',basis.evidence);
    const goal=choose('Which goal will guide your tests?',Object.fromEntries(Object.entries(GOALS).map(([k,v])=>[k,k+' · '+v])),old.goal);
    const axis=choose('Which input will you investigate?',Object.fromEntries(test.params.map(p=>[p.id,p.label])),old.axis);
    if(test.params.length===1) axis.value=test.params[0].id;
    const mode=choose('What evidence will you collect?',modes,old.mode);
    const tip=add('div','');const note=add('p','');note.role='status';
    function update() {
      const param=test.params.find(p=>p.id===axis.value);
      mode.options[2].disabled=!!param && param.max-param.min<2*(param.step||1);
      if(mode.options[2].disabled && mode.value==='spread') mode.value='';
      reference(tip,goal.value);note.textContent='';
    }
    goal.onchange=axis.onchange=update; update();
    button('Open the bench',()=>{
      if(![goal,axis,mode].every(f=>f.reportValidity()))return;
      const matched=basis.goal?goal.value===basis.goal:null;
      (data.plans ||= []).push({id,goal:goal.value,axis:axis.value,mode:mode.value,matched});
      save();
      if(matched===false){
        note.textContent=[basis.misconception,basis.why,'Review '+basis.goal+' · '+basis.practice+' (p. '+basis.page+').'].join(' ');
        note.scrollIntoView({block:'nearest'});return;
      }
      it.plan={goal:goal.value,axis:axis.value,mode:mode.value};
      save();popup.close();start();
    },true);
    button('Back',()=>popup.close());
    popup.oncancel=null;
  }
  function requirement(plan,test,rows) {
    const p=test.params.find(x=>x.id===plan.axis);
    const values=rows.map(r=>r.v[p.id]);
    if(plan.mode==='spread')return new Set(values).size>=3?'':'Use three different values for '+p.label+'.';
    const pair=rows.some(a=>rows.some(b=>a.v[p.id]!==b.v[p.id] && test.params.every(x=>x===p||a.v[x.id]===b.v[x.id])));
    return pair?'':'Vary '+p.label+' in two trials. Keep all other inputs identical.';
  }
  function review(id,test,it,result,data,save,retry,advance) {
    const basis=TEAM.reviews[id], plan=it.plan;
    show('TMMi Level 2  /  Review',test.object);
    add('p',plan.goal+' · '+GOALS[plan.goal]);
    add('p',test.promise);
    const word=v=>test.outcomeWords[v?0:1];
    const options={};
    result.rows.forEach((r,i)=>{
      options[i+1]='Trial '+(i+1);
      add('p',options[i+1]+' • '+test.params.map(p=>p.id+' '+r.v[p.id]).join(', ')+' → expected '+word(r.e)+', observed '+word(r.o)+', rule '+word(r.p)).className='record';
    });
    const row=choose('Which trial supports your decision?',options);
    const action=choose('What should happen next?',{record:'Report a demonstrated fault',limited:'Record limited coverage without a confirmed fault',retry:'Revise the plan and run again'});
    if(basis.evidence)add('p',basis.evidence);
    const reviewGoal=choose('Which TMMi goal supports this decision?',Object.fromEntries(Object.entries(GOALS).map(([k,v])=>[k,k+' · '+v])));
    const source=add('div','');
    const feedback=add('p','');
    feedback.role='status';
    function reset(){feedback.textContent='';commit.hidden=true;evaluate.hidden=false;}
    const evaluate=button('Check decision',()=>{
      if(!row.reportValidity()||!action.reportValidity()||!reviewGoal.reportValidity())return;
      const r=result.rows[Number(row.value)-1];
      const proof=r.e===r.p&&r.o!==r.p;
      const valid=action.value==='retry'||(action.value==='record'?proof:!result.caught);
      const match=!basis.goal||basis.goal===reviewGoal.value;
      data.log.push({id,plan,reviewGoal:reviewGoal.value,rows:result.rows,trial:Number(row.value),decision:action.value,consistent:valid,goalMatch:basis.goal?match:null});
      save();
      const lines=[valid?'The selected action is supported by this run.':result.caught?'A trial contradicted the rule. Select the row that demonstrates it.':'This row does not establish a fault. Check the rule, expectation and observation.'];
      if(basis.goal) lines.push('Team reference • '+basis.goal+' '+GOALS[basis.goal]+' · '+basis.practice+' · p. '+basis.page,basis.why,(!match||!valid)?basis.misconception:'');
      else lines.push('Goal for discussion • '+reviewGoal.value+' · '+GOALS[reviewGoal.value]+'. Only trial evidence is checked automatically.');
      feedback.textContent=lines.join(' ');
      commit.hidden=false; evaluate.hidden=true;
      const redo=action.value==='retry';
      commit.textContent=redo?'Revise plan':'Continue the journey';
      commit.hidden=!valid||!match;
      if(!valid||!match)evaluate.hidden=false;
      commit.onclick=()=>{popup.close();if(redo)retry();else advance();};
      feedback.scrollIntoView({block:'nearest'});
    },true);
    const commit=button('Continue',null,true);
    commit.hidden=true;
    reviewGoal.onchange=()=>{reset();reference(source,reviewGoal.value);};
    row.onchange=action.onchange=reset;
    button('Back to results',()=>popup.close());
    popup.oncancel=null;
  }
  function report(data) {
    show('Learning record  /  This browser','Your field notes');
    add('p',data.log.length+' review attempts across all paths. Compare your explanations with a reviewer. No automatic TMMi rating is assigned.');
    for(const unit of ['K1','K2','K3']){
      const selected=new Set([...(data.plans||[]).map(x=>x.goal),...data.log.map(x=>x.reviewGoal)].filter(k=>k&&MODEL[k.slice(0,3)]?.unit===unit));
      add('p',unit+' • Goals explored: '+([...selected].join(', ')||'—'));
    }
    data.log.forEach(x=>add('p',x.id+' · '+x.plan.goal+' → '+(x.reviewGoal||'—')+' · trial '+x.trial+' · '+x.decision+' · '+(x.consistent?'supported':'revise')).className='record');
    questions.forEach((q,i)=>{
      add('h3',(i+1)+'. '+q);
      add('p','Before • '+(data.pre?.[i]||'—'));
      add('p','After • '+(data.post?.[i]||'—'));
      const mapped=TEAM.reviews[TEAM.questionTasks[i]];
      if(data.finished && mapped?.goal)reference(add('div',''),mapped.goal);
      if(TEAM.keys[i] && data.finished)add('p','Team reference • '+TEAM.keys[i]);
    });
    button('Download record (.json)',()=>{
      const {pre,post,log,started,finished}=data;
      const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,questions,pre,post,log,plans:data.plans||[],elapsedMinutes:finished?Math.round((finished-started)/60000):null},null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.download='Journey-record.json';link.href=url;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
    },true);
    button('Close',()=>popup.close());popup.oncancel=null;
  }
  return {library,check,plan,review,report,requirement,active:()=>popup.open};
})();
