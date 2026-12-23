import type { ConvReport } from './outputs';
import { schedule } from './programme';

interface Page {title:string;rows:string[][];footer:string}

// Both the approval screen and the script-free print copy consume exactly this projection.
export function proposalPages(report:ConvReport):Page[] {
  const plan=report.programme;
  if(!plan)throw new Error('Open a saved programme first.');
  const rows=schedule(plan);
  const footer='Programme proposal · '+report.id+' · Version '+report.version+' · For discussion';
  return [{
    title:'Transformation programme',
    rows:[
      ['Site purpose',plan.purpose],
      ['Conditions for success',plan.conditions.join(' · ')],
      ['How we work','One consultant supports one department at a time. Each team chooses a trial and decides what to adopt.'],
      ...rows.map(m=>[m.span+'  /  '+m.name,m.objective]),
      ['Sustaining the change','Confirm the process in daily work. Take shared obstacles to the weekly tier meeting. Bring the decision back to the next shift.'],
    ],footer,
  }, ...rows.map(m=>({
    title:m.name+'  /  '+m.span,
    rows:[
      ['Condition for success',m.condition],['Team objective',m.objective],
      ['Individual habit to try',m.habit],['Why this handover matters',m.interface],
      ['Week '+m.start+' workshop',m.workshop],['Between sessions',m.practice],
      ['What to bring back',m.evidence],['Week '+m.end+' review',m.review],
      ['Confirm in practice',m.sustain],
    ],footer,
  }))];
}

const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export function printableProposal(pages:Page[]) {
  const html=`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Transformation programme</title><style>
    @page{size:A4;margin:17mm}body{margin:0;color:#193645;font:12pt/1.4 Arial,sans-serif;overflow-wrap:anywhere}
    main{max-width:175mm;margin:auto;padding:1em}section+section{break-before:page}
    section{border-top:5px solid #007971;margin-bottom:2em}
    h1{font-size:22pt;margin:1em 0}h2{color:#00655f;font-size:12pt;margin:0}
    article{border-top:1px solid #bcd4d3;padding:8pt 0;break-inside:avoid}
    p{margin:3pt 0 0}footer{color:#465c6a;font-size:10pt;margin-top:12pt}
    @media print{main{padding:0}section{margin:0}}</style>
    <main>${pages.map(p=>`<section><h1>${esc(p.title)}</h1>${p.rows.map(([k,v])=>
      `<article><h2>${esc(k)}</h2><p>${esc(v)}</p></article>`).join('')}<footer>${esc(p.footer)}</footer></section>`).join('')}</main></html>`;
  return new Blob([html],{type:'text/html;charset=utf-8'});
}
export function workingPages(report:ConvReport,view:string):Page[] {
  const plan=report.programme;
  if(!plan)throw new Error('Open a saved programme first.');
  if(view==='Blueprint')return proposalPages(report);
  const participant=view==='Participant workbook';
  const footer=view+' · '+report.id+' · Version '+report.version+' · Proposed for discussion';
  return schedule(plan).map(m=>({
    title:m.name+'  /  '+m.span,
    rows:[
      ['Site purpose',plan.purpose],
      ['Team objective · '+m.condition,m.objective],
      ['Individual habit to try',m.habit],
      ['Week '+m.start+' workshop',m.workshop],
      ...(participant?[
        ['What will I try with the team?',m.practice],
        ['My choice, who can help and what we expect to see','__________________________________________________'],
        ['Evidence to bring back',m.evidence],
        ['Week '+m.end+' · What happened? What will we change?',m.review],
        ['Our decision and how we will check it again','__________________________________________________'],
      ]:[
        ['Facilitate the handover',m.interface+' Invite the receiving team to challenge the example.'],
        ['Between sessions',m.practice+' Ask for a volunteer, a prediction and a reason to stop.'],
        ['Review the evidence',m.evidence+' Ask what else could explain the result.'],
        ['Week '+m.end+' · Check and act',m.review+' Ask who will revisit the decision on another shift.'],
        ['Daily to weekly','Name the obstacle the team cannot remove. Agree what goes to the weekly tier and who brings back the decision.'],
      ]),
      ['Confirm in practice',m.sustain],
    ],footer,
  }));
}
