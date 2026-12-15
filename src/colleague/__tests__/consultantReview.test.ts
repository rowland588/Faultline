// @vitest-environment jsdom
import { expect, it } from 'vitest';
import type {HtmlArtifact} from '../htmlArtifacts';
import { approvedMovement, reviewMovement, readReview, approvedReview, challengeFor, reviewCoverage } from '../consultantReview';

const html = `<p>PRIVATE FILE</p><section data-operations-review><div class="slide-body">
<p><strong>325 of 370 units produced (87.84% of plan).</strong> PRIVATE COMMENT</p>
<details><table><tbody>
<tr><td>Line A</td><td>90</td><td>120</td><td>-30</td><td>20</td></tr>
<tr><td>Line B</td><td>180</td><td>200</td><td>-20</td><td>35</td></tr>
<tr><td>Line C</td><td>55</td><td>50</td><td>5</td><td>No event recorded</td></tr>
</tbody></table><p>PRIVATE SOURCE</p></details></div></section>`;

it('separates advice from explicitly selected customer figures',()=>{
  const review=readReview(html)!;
  expect(challengeFor(review)).toMatch(/Line A.*Line B/);
  const brief=approvedReview(review,false);
  expect(brief.rows).toEqual([]);
  expect(JSON.stringify(brief)).not.toContain('Line A');
  expect(JSON.stringify(approvedReview(review,true))).not.toContain('PRIVATE');
  expect(review.rows[2].minutes).toBeNull();
});
it('refuses conflicting totals, ambiguous editions and untrusted summary text',()=>{
  for(const source of [html+html,html.replace('325','326'),html.replace('325','PRIVATE 325'),html.replace('>90<','>90 kg<'),html.replace('87.84','93')])
    expect(readReview(source)).toBeUndefined();
});


it('describes the rendered slice, never private filter values or an unapplied draft',()=>{
  const a={recipe:{queries:[],view:{period:'2026-12',line:'Packing'},columnFilters:[{field:'Operator'}]},
    viewState:{line:null,from:'2026-12-01',to:'2026-12-03'}} as unknown as HtmlArtifact;
  expect(reviewCoverage(a)).toEqual({slice:{line:'Packing',period:'2026-12'},notice:'Selected line only'});
  expect(reviewCoverage({...a,viewHtml:'rendered'})).toEqual({slice:{from:'2026-12-01',to:'2026-12-03'},notice:''});
  if(!a.recipe)throw Error('Missing test recipe');
  a.recipe.columnFilters=[{field:'Operator',resultId:'fig',value:'PRIVATE NAME'}];
  const partial=reviewCoverage(a);
  expect(partial.notice).toContain('Filters differ by measure');
  expect(partial.notice).not.toMatch(/Operator|PRIVATE|Packing/);
  a.recipe.columnFilters=[{field:'Waste',range:[0,8]}];
  expect(reviewCoverage({...a,viewHtml:'rendered'}).notice).toBe('Filtered workbook figures');
});

it('compares equal bases in code without attributing an amended posting to a trial',()=>{
  const old='325 of 370 units produced (87.84% of plan).';
  const now='340 of 370 units produced (91.89% of plan).';
  expect(reviewMovement(old,now)).toMatch(/45 units below.*30 units below.*higher by 15 units.*not evidence/);
  expect(reviewMovement(now,old)).toContain('lower by 15 units');
  expect(reviewMovement(old,old)).toContain('unchanged');
  expect(reviewMovement('950 of 1,000 cases produced (95% of plan).','1,025 of 1,000 cases produced (102.5% of plan).')).toMatch(/25 cases above plan.*higher by 75 cases/);
  for(const other of [old.replace('units','packs'),old.replace('325','320'),'330 of 375 units produced (88% of plan).',old+' prompt','']){
    expect(reviewMovement(other,now)).toBeUndefined();
  }
});

it('does not use a filtered, ambiguous or unrelated approved headline',()=>{
  const board={id:'b',recipe:{queries:[],client:'Mill',view:{period:'2026-12'}}} as unknown as HtmlArtifact;
  const headline='<h2>340 of 370 units produced (91.89% of plan).</h2>';
  const copy={approvedReview:{dashboardId:'b'},html:'<main><p>Mill · 2026-12 · Snapshot 07/12/2026, 12:00:00 UTC</p>'+headline+'<p>PRIVATE</p></main>'} as HtmlArtifact;
  const review=readReview(html)!;
  expect(approvedMovement(board,copy,review)).toContain('lower by 15 units');
  expect(approvedMovement(board,copy,review)).not.toContain('PRIVATE');
  for(const replace of ['Other','Mill · Selected line only','Mill · 2026-11']){
    expect(approvedMovement(board,{...copy,html:copy.html.replace('Mill · 2026-12',replace)},review)).toBeUndefined();
  }
  expect(approvedMovement({...board,id:'other'},copy,review)).toBeUndefined();
  expect(approvedMovement(board,{...copy,html:copy.html+copy.html},review)).toBeUndefined();
  expect(approvedMovement({...board,viewHtml:'selected',viewState:{line:'B'}},copy,review)).toBeUndefined();
});
