#!/usr/bin/env node
'use strict';
/* node build.js  ->  index.html (one file, classic scripts, opens straight from disk).
   Also checks the story for broken links and for trials that cannot be caught. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPTS = ['content/story.js', 'src/art.js', 'src/world.js', 'src/testlab.js', 'src/study.js', 'src/game.js'];

function read(file) {
  try {
    return fs.readFileSync(path.join(__dirname, file), 'utf8');
  } catch (err) {
    console.error('build: cannot read ' + file + ' (' + err.code + ')');
    process.exit(1);
  }
}

function evaluate(file, name) {
  const box = { module: { exports: null } };
  vm.createContext(box);
  vm.runInContext(read(file), box, { filename: file });
  return box.module.exports || box[name];
}

/* Every combination of slider values, up to a limit. */
function findFault(TestLab, test) {
  let total = 1;
  const axes = test.params.map(p => {
    const values = [];
    const step = p.step > 0 ? p.step : 1;
    for (let i = 0; p.min + i * step <= p.max + 1e-9 && i < 100000; i++) values.push(TestLab.snap(p, p.min + i * step));
    total *= values.length;
    return values;
  });
  if (total > 500000) return null;
  let found = 0;
  const v = {};
  (function walk(i) {
    if (i === axes.length) {
      if (TestLab.evalCond(test.rule, v) !== TestLab.evalCond(test.actual, v)) found++;
      return;
    }
    for (const value of axes[i]) { v[test.params[i].id] = value; walk(i + 1); }
  })(0);
  return { found, total };
}

function checkStory(S, TestLab) {
  const problems = [];
  const say = m => problems.push(m);
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  if (!S || !S.nodes || !S.areas) return ['content/story.js does not define STORY with nodes and areas'];
  if (!has(S.nodes, S.start)) say('start node "' + S.start + '" does not exist');
  for (const [id, n] of Object.entries(S.nodes)) {
    const area = has(S.areas, n.area) ? S.areas[n.area] : null;
    if (!area) say(id + ': unknown area "' + n.area + '"');
    else if (n.marker && !has(area.markers, n.marker)) say(id + ': area "' + n.area + '" has no marker "' + n.marker + '"');
    if (n.speaker && !has(S.characters, n.speaker)) say(id + ': unknown speaker "' + n.speaker + '"');
    for (const c of n.choices || []) if (!has(S.nodes, c.next)) say(id + ': choice leads to missing node "' + c.next + '"');
    if (n.test && !has(S.tests, n.test)) say(id + ': unknown test "' + n.test + '"');
    if (!n.test && !n.ending && !(n.choices || []).length) say(id + ': dead end (no choices, test or ending)');
  }
  for (const [id, t] of Object.entries(S.tests || {})) {
    for (const key of ['onCaught', 'onMissed']) if (!has(S.nodes, t[key])) say('test ' + id + ': ' + key + ' points to missing node "' + t[key] + '"');
    if (!t.params || !t.params.length || !t.rule || !t.actual) { say('test ' + id + ': needs params, rule and actual'); continue; }
    const r = findFault(TestLab, t);
    if (r && !r.found) say('test ' + id + ': no slider setting shows a fault, so it can never be caught');
    if (r && r.found === r.total) say('test ' + id + ': every setting is faulty');
  }
  const seen = new Set();
  const queue = [S.start];
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id) || !has(S.nodes, id)) continue;
    seen.add(id);
    const n = S.nodes[id];
    if (n.ending) continue;
    const t = n.test && has(S.tests, n.test) ? S.tests[n.test] : null;
    if (t) queue.push(t.onCaught, t.onMissed);
    else for (const c of n.choices || []) queue.push(c.next);
  }
  const lost = Object.keys(S.nodes).filter(id => !seen.has(id));
  if (lost.length) say('nodes that cannot be reached: ' + lost.join(', '));
  return problems;
}

/* One <script> per file; a closing tag inside a string must not end the block. */
function inline(file) {
  let code = read(file);
  try { new vm.Script(code, { filename: file }); } catch (err) {
    console.error('build: syntax error in ' + file + ': ' + err.message);
    process.exit(1);
  }
  code = code.replace(/<\/(script)/gi, '<\\/$1');
  if (/<script/i.test(code)) code = code.replace(/<!--/g, '<\\!--').replace(/<(script)/gi, '\\x3C$1');
  return '<script>\n/* ' + file + ' */\n' + code + '\n</script>';
}

const css = read('src/styles.css');
const goals = JSON.parse(read('content/goals.json'));
const team = JSON.parse(read('content/team.json'));
const model = JSON.parse(read('content/model.json'));
const gaps = [];
const tasks = Object.keys(evaluate('content/story.js','STORY').tests).flatMap(id=>[id+'Plan',id]);
const coverage={K1:new Set(),K2:new Set(),K3:new Set()};
for(const id of tasks){
  const ref=team.reviews[id];
  if(!ref) throw Error('Missing task: '+id);
  if (!ref.prompt || ref.options?.length!==3 || !ref.options[ref.correct]) throw Error('Invalid decision for '+id);
  const area=model[ref.goal.slice(0,3)];
  if(ref.goal && !goals[ref.goal]) throw Error('Unknown goal for '+id);
  const practice=area?.goals[ref.goal]?.[ref.practice];
  if(ref.practice && !practice) throw Error('Check practice for '+id);
  if(practice){
    ref.page=String(practice[1]);
    coverage[area.unit].add(ref.goal);
  }
  if(!practice || !ref.why.trim() || !ref.evidence.trim()) gaps.push(id);
}
for(const [k,set] of Object.entries(coverage)){
  console.log(k+' distinct mapped goals: '+set.size+'/2');
  if(set.size<2) gaps.push(k);
}
const distinct=key=>new Set(tasks.map(t=>team.reviews[t][key].trim()).filter(Boolean)).size;
if(distinct('misconception')<3)gaps.push('3 misconceptions');
if(distinct('evidence')<6)gaps.push('6 evidence items');
if(team.keys.length!==8 || team.keys.some(k=>!k.trim()))gaps.push('answer key');
if(team.questionTasks.length!==8 || team.questionTasks.some(t=>!tasks.includes(t)))gaps.push('question references');
if(!team.case.trim())gaps.push('case');
if(team.contributions.some(x=>!x.trim()))gaps.push('contributions');
if(!(Number(team.pilot.count)>=3) || Object.values(team.pilot).some(x=>!String(x).trim()))gaps.push('pilot');
if(gaps.length){
  console.warn('Pending team input: '+gaps.join(', '));
  if(process.argv.includes('--final')) process.exit(2);
}
// Keep pilot information and names out of the player file.
const publicData={reviews:team.reviews,case:team.case};
const safe = obj => JSON.stringify(obj).replace(/</g,'\\u003c');
const js = '<script>var TEAM='+safe(publicData)+', MODEL='+safe(model)+', GOALS='+safe(goals)+'</script>\n' + SCRIPTS.map(inline).join('\n');
const html = read('src/template.html')
  .replace('<!--CSS-->', () => css)
  .replace('<!--JS-->', () => js);

fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('build: wrote index.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');

const problems = checkStory(evaluate('content/story.js', 'STORY'), require('./src/testlab.js'));
if (problems.length) {
  console.log('story check: ' + problems.length + ' problem(s)');
  for (const p of problems) console.log('  - ' + p);
  process.exitCode = 2;
} else {
  console.log('story check: ok');
}
