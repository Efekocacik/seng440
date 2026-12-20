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
    add('p','Eight short answers • For the pilot, complete all eight before and after play. Avoid personal details. Responses stay on this device unless you export them.');
    const answers=data[phase] ||= [];
    questions.forEach((q,i)=>{
      const f=add('textarea','',add('label',(i+1)+'. '+q));
      f.rows=2;
      f.maxLength=450;
      f.value=answers[i]||'';
      f.oninput=()=>{answers[i]=f.value;save();};
    });
    button(before?'Enter the world':'Compare answers',()=>{
      const missing=Array.from(popup.querySelectorAll('textarea')).find(f=>!f.value.trim());
      if(missing){missing.setCustomValidity('Answer each item or enter “I don’t know”.');missing.reportValidity();missing.addEventListener('input',()=>missing.setCustomValidity(''),{once:true});return;}
      if (!before) data.finished ||= Date.now();
      save(); popup.close();done();
    },true);
    button(before?'Skip for free play':'Close',()=>{popup.close();if(before)done();});
    popup.oncancel=()=>{if(before)done();};
  }
  const modes={pair:'Controlled pair • vary one input',spread:'Range check • three distinct values'};
  function decision(basis){
    const group=add('fieldset','');
    add('legend',basis.prompt,group);
    const radios=basis.options.map((option,i)=>{
      const label=add('label','',group);
      const radio=add('input','',label);
      radio.type='radio';radio.name='decision';radio.value=i;radio.required=true;
      label.append(document.createTextNode(' '+option));
      return radio;
    });
    return {group,read:()=>radios.findIndex(x=>x.checked),valid:()=>radios[0].reportValidity()};
  }
  function optionsFor(id) {
    const group={
      bridgePlan:['2.2 G3','2.5 G1','2.4 G3','2.1 G1'],
      bridge:['2.4 G2','2.6 G3','2.3 G2','2.2 G5'],
      remedyPlan:['2.4 G1','2.3 G1','2.5 G3','2.1 G3'],
      remedy:['2.6 G2','2.4 G4','2.1 G1','2.2 G1'],
      gatePlan:['2.3 G1','2.1 G2','2.6 G1','2.2 G3'],
      gate:['2.5 G2','2.4 G3','2.6 G3','2.3 G3']
    }[id];
    const expected=TEAM.reviews[id].goal;
    if(!group.includes(expected))group[0]=expected;
    return Object.fromEntries(group.map(k=>[k,k+' · '+GOALS[k]]));
  }
  function plan(test,id,it,save,start,data) {
    const old=it.plan||{};
    const basis=TEAM.reviews[id+'Plan'];
    show('TMMi Level 2  /  Plan',test.object);
    add('p',test.promise);
    if(basis.evidence) add('p',basis.evidence);
    const pick=decision(basis);
    const goal=choose('Which goal best supports this process decision?',optionsFor(id+'Plan'),old.goal);
    const axis=choose('Which input will you investigate?',Object.fromEntries(test.params.map(p=>[p.id,p.label])),old.axis);
    if(test.params.length===1) axis.value=test.params[0].id;
    const mode=choose('What evidence will you collect?',modes,old.mode);
    const cue=add('p','');
    const tip=add('div','');const note=add('p','');note.role='status';
    function update() {
      const param=test.params.find(p=>p.id===axis.value);
      mode.options[2].disabled=!!param && param.max-param.min<2*(param.step||1);
      if(mode.options[2].disabled && mode.value==='spread') mode.value='';
      cue.textContent={bridge:'Compare wet and dry ropes at the same load.',remedy:'Investigate the upper dose limit with three values at the same eligible weight.',gate:'Compare both limits with a mid-travel weight in one range check.'}[id];
      reference(tip,goal.value);note.textContent='';
    }
    pick.group.onchange=()=>{note.textContent=''};
    goal.onchange=axis.onchange=update; update();
    let misses=0;
    const go=button('Open the bench',()=>{
      if(!pick.valid()||![goal,axis,mode].every(f=>f.reportValidity()))return;
      const shape=id==='bridge'?axis.value==='wet'&&mode.value==='pair':mode.value==='spread'&&(id==='gate'||axis.value==='drops');
      const selected=pick.read(),matched=goal.value===basis.goal && selected===Number(basis.correct);
      (data.plans ||= []).push({id,selected,goal:goal.value,axis:axis.value,mode:mode.value,matched:matched&&shape});
      save();
      const ok=matched&&shape;
      if(!ok&&misses<2){
        misses++;
        note.textContent=(!matched?[selected!==Number(basis.correct)?'Reconsider the process decision.':'Your action fits. Reconsider the goal.',basis.misconception,basis.why,'Review '+basis.goal+' · '+basis.practice+' (p. '+basis.page+').'].join(' '):cue.textContent+' Adjust the input and comparison type.')+(misses>=2?' Press the button again to go on anyway. The review will show what the team chose.':'');
        if(misses>=2)go.textContent='Open the bench anyway';
        note.scrollIntoView({block:'nearest'});return;
      }
      const flaws=[];
      if(!ok){
        if(selected!==Number(basis.correct))flaws.push('Process decision: the team chose "'+basis.options[Number(basis.correct)]+'".');
        if(goal.value!==basis.goal)flaws.push('Goal: the team chose '+basis.goal+' · '+GOALS[basis.goal]+' · '+basis.practice+' (p. '+basis.page+').');
        if(!shape)flaws.push(cue.textContent+' (input and comparison type)');
        flaws.push(basis.why);
      }
      it.plan={id,selected,goal:goal.value,axis:axis.value,mode:mode.value,flaws};
      save();popup.close();start();
    },true);
    button('Back',()=>popup.close());
    popup.oncancel=null;
  }
  function requirement(plan,test,rows) {
    const p=test.params.find(x=>x.id===plan.axis);
    if(plan.id==='remedy' && !rows.some(a=>a.v.weight>=40 && [5,6,7].every(d=>rows.some(b=>b.v.weight===a.v.weight&&b.v.drops===d))))return 'Use a single eligible weight. Check the upper endpoint and its two immediate neighbors.';
    if(plan.id==='gate' && (![20,60].every(v=>rows.some(r=>r.v.stones===v))||!rows.some(r=>r.v.stones>=35&&r.v.stones<=45)))return 'Use both limits and a mid-travel weight between 35 and 45 stones.';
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
    if(plan.flaws?.length){add('h3','Plan check • you went on without the team plan');add('p',plan.flaws.join(' '));}
    const word=v=>test.outcomeWords[v?0:1];
    const options={};
    result.rows.forEach((r,i)=>{
      options[i+1]='Trial '+(i+1);
      add('p',options[i+1]+' • '+test.params.map(p=>p.id+' '+r.v[p.id]).join(', ')+' → expected '+word(r.e)+', observed '+word(r.o)+', rule '+word(r.p)).className='record';
    });
    const row=choose('Which trial supports your decision?',options);
    const action=choose('What should happen next?',{record:'Report a demonstrated fault',limited:'Record limited coverage without a confirmed fault',retry:'Revise the plan and run again'});
    if(basis.evidence)add('p',basis.evidence);
    const pick=decision(basis);
    const reviewGoal=choose('Which goal supports the process decision above?',optionsFor(id));
    const source=add('div','');
    const feedback=add('p','');
    feedback.role='status';
    function reset(){feedback.textContent='';commit.hidden=true;evaluate.hidden=false;}
    let tries=0;
    const evaluate=button('Check decision',()=>{
      if(!pick.valid()||!row.reportValidity()||!action.reportValidity()||!reviewGoal.reportValidity())return;
      const r=result.rows[Number(row.value)-1];
      const proof=r.e===r.p&&r.o!==r.p;
      const valid=action.value==='retry'||(action.value==='record'?proof:!result.caught);
      const selected=pick.read(),match=selected===Number(basis.correct)&&basis.goal===reviewGoal.value;
      tries++;
      data.log.push({id,plan,selected,reviewGoal:reviewGoal.value,rows:result.rows,trial:Number(row.value),decision:action.value,consistent:valid,goalMatch:basis.goal===reviewGoal.value,processMatch:selected===Number(basis.correct)});
      save();
      const lines=[valid?'The selected action is supported by this run.':result.caught?'A trial contradicted the rule. Select the row that demonstrates it.':'This row does not establish a fault. Check the rule, expectation and observation.'];
      if(!match)lines.push(selected!==Number(basis.correct)?'Reconsider the process decision.':'Review the selected goal.');
      if(basis.goal) lines.push('TMMi reference • '+basis.goal+' '+GOALS[basis.goal]+' · '+basis.practice+' · p. '+basis.page,basis.why,(!match||!valid)?basis.misconception:'');
      else lines.push('Goal for discussion • '+reviewGoal.value+' · '+GOALS[reviewGoal.value]+'. Only trial evidence is checked automatically.');
      if((!valid||!match)&&tries>=2)lines.push('You can continue anyway. The reference above shows what the team chose.');
      feedback.textContent=lines.join(' ');
      commit.hidden=false; evaluate.hidden=true;
      const redo=action.value==='retry';
      const stuck=!valid||!match;
      commit.textContent=redo?'Revise plan':stuck?'Continue anyway':'Continue the journey';
      commit.hidden=stuck&&tries<2;
      if(stuck)evaluate.hidden=false;
      commit.onclick=()=>{popup.close();if(redo)retry();else advance();};
      feedback.scrollIntoView({block:'nearest'});
    },true);
    const commit=button('Continue',null,true);
    commit.hidden=true;
    reviewGoal.onchange=()=>{reset();reference(source,reviewGoal.value);};
    pick.group.onchange=row.onchange=action.onchange=reset;
    button('Back to results',()=>popup.close());
    popup.oncancel=null;
  }
  function report(data,save) {
    show('Learning record  /  This browser','Your field notes');
    add('p',data.log.length+' review attempts across all paths. Compare your explanations with a reviewer. No automatic TMMi rating is assigned.');
    for(const unit of ['K1','K2','K3']){
      const selected=new Set([...(data.plans||[]).map(x=>x.goal),...data.log.map(x=>x.reviewGoal)].filter(k=>k&&MODEL[k.slice(0,3)]?.unit===unit));
      add('p',unit+' • Goals explored: '+([...selected].join(', ')||'—'));
    }
    data.log.forEach(x=>add('p',x.id+' · '+x.plan.goal+' → '+(x.reviewGoal||'—')+' · trial '+x.trial+' · '+x.decision+' · '+(x.consistent&&x.processMatch&&x.goalMatch?'supported':'revise')).className='record');
    const feedback=data.feedback ||= [];
    const code=data.code ||= crypto.getRandomValues(new Uint32Array(2)).join('-');
    save();
    const count=a=>questions.filter((q,i)=>a?.[i]?.trim()).length;
    add('h3','G18 • Pilot feedback');
    add('p','Pre-test '+count(data.pre)+'/8 • Post-test '+count(data.post)+'/8. '+(data.finished?'':'Partial record. ')+ 'Do not include names or contact details. The download stays on your device.');
    ['Where did you get stuck, if anywhere?','Describe a decision and how the feedback affected it.','What one thing would you change?'].forEach((q,i)=>{
      const label=add('label',q);label.lang='en';
      const f=add('textarea','',label);f.rows=2;f.maxLength=700;f.value=feedback[i]||'';
      f.oninput=()=>{feedback[i]=f.value;save()};
    });
    const note=add('p','');note.role='status';
    button('Download record (.json)',()=>{
      const {pre,post,log,started,finished}=data;
      const record={version:1,build:'g19-release-1',code,questions,pre,post,log,feedback,plans:data.plans||[],completed:!!finished,elapsedMinutes:Math.round(((finished||Date.now())-started)/60000)};
      const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.download='G18-pilot-'+code+'.json';link.href=url;link.click();
      note.textContent='Check your Downloads folder. If you agree to share, send only your latest JSON file privately to G19.';
      setTimeout(()=>URL.revokeObjectURL(url),2000);
    },true);
    add('h3','Your answers');
    questions.forEach((q,i)=>{
      add('h3',(i+1)+'. '+q);
      add('p','Before • '+(data.pre?.[i]||'—'));
      add('p','After • '+(data.post?.[i]||'—'));
    });
    button('Close',()=>popup.close());popup.oncancel=null;
  }
  return {library,check,plan,review,report,requirement,active:()=>popup.open};
})();
