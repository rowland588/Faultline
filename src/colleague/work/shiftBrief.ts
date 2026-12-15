import {activeClientNow} from '../../lib/activeClient';
import {challengeFor,readReview,reviewCoverage,reviewPeriodFor,type Review} from '../consultantReview';
import {dashboardWorkHref} from '../dashboardNavigation';
import {checkedReviewEdition} from '../dashboardTracking';
import {explorationOn} from '../dashboardView';
import {floorEvidence,reviewComparison} from '../decisionEvidence';
import {standingArtifacts,type StandingArtifact} from '../htmlArtifacts';
import type {Evidence} from './briefing';

export function nextCheck(review:Review){
  const gap=Math.max(...review.rows.map(r=>r.plan-r.actual));
  if(gap<=0)return 'Compare the next shift on the same product and planned hours. Did it meet plan without overtime?';
  const worst=review.rows.filter(r=>r.plan-r.actual===gap);
  const row=worst[0];
  if(worst.length!==1 || !row?.minutes)return 'Match the production windows to the stop log. Check missing events and planned hours before comparing running rates.';
  return 'Match '+row.line+'’s '+row.minutes.toLocaleString('en-GB')+' recorded stop minutes to the run. Did output per running minute also fall on the same product?';
}

function reviewHeadline(review:Review){
  const gap=Math.max(...review.rows.map(r=>r.plan-r.actual));
  const missed=review.rows.filter(r=>r.plan-r.actual===gap);
  if(gap<=0)return 'All displayed lines met plan.';
  return missed.map(r=>r.line).join(', ')+' had the largest shortfall ('+gap.toLocaleString('en-GB',{maximumFractionDigits:2})+').';
}

async function readBoard(owner:string,client:string,board:StandingArtifact,allowed:StandingArtifact[],files:Evidence[]){
  if(explorationOn(board.viewState)||reviewCoverage(board).notice)return;
  const review=readReview(board.html);
  if(!review||new Set(review.rows.map(r=>r.line)).size!==review.rows.length)return;
  const ctx={userId:owner,conversationId:board.conversationId,now:Date.now()};
  const {fresh}=await checkedReviewEdition(ctx,board);
  const {copy,change}=reviewComparison(fresh,allowed,review);
  const floor=await floorEvidence(ctx,client,'',review).catch(()=>undefined);
  const walk=floor && files.find(f=>(f.kind==='Walk'||f.kind==='Meeting · walk') && f.href==='/ai?'+new URLSearchParams({c:floor.id}));
  const comparison=copy && change?{approvedAt:copy.at,change}:undefined;
  return {
    href:dashboardWorkHref(fresh),walkHref:walk?.href,approvedHref:comparison&&copy?dashboardWorkHref(copy):undefined,
    facts:{title:fresh.title,savedAt:fresh.updatedAt,period:reviewPeriodFor(fresh)||'Period unspecified',
      lead:review.lead,headline:reviewHeadline(review),lines:review.rows.slice(0,30),lineCount:review.rows.length,challenge:challengeFor(review),check:nextCheck(review),comparison,
      walk:walk&&floor?floor.evidence:undefined}
  };
}

export type ShiftBrief=NonNullable<Awaited<ReturnType<typeof readBoard>>>;

// The workspace list controls visibility. Recheck each underlying workbook
// before quoting a saved edition. Never refresh a connector or add up boards.
export async function shiftBriefs(owner:string,client:string,files:Evidence[]){
  if(!owner||!client||!files.some(f=>f.kind==='Dashboard'))return [];
  const visible=new Set(files.filter(f=>f.kind==='Dashboard'||f.kind==='HTML').map(f=>f.href));
  const allowed=(await standingArtifacts()).filter(a=>a.client===client&&visible.has(dashboardWorkHref(a)));
  const boards=allowed.filter(a=>a.recipe?.client===client && a.html.includes('data-operations-review'))
    .sort((a,b)=>b.updatedAt-a.updatedAt);
  const result:ShiftBrief[]=[];
  for(const board of boards){
    const reading=await readBoard(owner,client,board,allowed,files).catch(()=>undefined);
    if(reading)result.push(reading);
    if(result.length===3)break;
  }
  return (await activeClientNow()).client===client?result:[];
}
