import {describe,expect,it} from 'vitest';
import {composeBoard, type BoardEdit} from '../dashboardComposition';
import {dashboardEdit} from '../dashboardDesignEdit';
import type {DashboardRecipe} from '../dashboardTracking';
import {handoverBoard} from '../roomShowcase';

function sample():DashboardRecipe {
  return {client:'demo',report:{id:'R',form:'report',title:'Review',at:1,updated:1,version:1,sections:[]},charts:[],
    queries:[{id:'loss',source:{id:'W',name:'Waste.xlsx',kind:'workbook'},title:'Waste kg',query:{measures:[{column:'Scrap',op:'sum'}]}}]};
}
describe('A meeting edits one dashboard',()=>{
  it('moves the entire result, keeps its source and restores automatic grouping on page removal',()=>{
    const recipe=sample();
    const edit=dashboardEdit('Luna, move Waste.xlsx to a separate page called Loss review')?.board;
    expect(edit).toEqual({op:'move',subject:'Waste.xlsx',page:'Loss review'});
    const moved=composeBoard(recipe,edit!);
    expect(moved.queries).toBe(recipe.queries);
    expect(composeBoard(moved,edit!).pages).toEqual(moved.pages);
    const elsewhere=composeBoard(moved,{op:'move',subject:'this figure',page:'Meeting'},'loss');
    expect(elsewhere.pages?.map(p=>p.results)).toEqual([[],['loss']]);
    const removed=composeBoard(elsewhere,{op:'remove',page:'Meeting'});
    expect(removed.queries).toBe(recipe.queries);
    expect(removed.pages).toEqual([{name:'Loss review',films:[],results:[]}]);
  });
  it('resolves library media, process steps and layouts in order, with no partial mutation on a later failure',()=>{
    const recipe=sample();
    const edits:BoardEdit[]=[{op:'film',page:'Meeting',subject:'How Pack Weight Spread Creates Giveaway'},
      {op:'diagram',page:'Meeting',subject:'Inspect -> Weigh -> Record'},{op:'layout',page:'Meeting',subject:'wallboard'},
      {op:'rename',page:'Meeting',subject:'Packing'}];
    const updated=edits.reduce((r,e)=>composeBoard(r,e),recipe);
    expect(updated.pages).toEqual([{name:'Packing',results:[],films:['e05'],steps:['Inspect','Weigh','Record'],layout:'wallboard'}]);
    expect(()=>composeBoard(updated,{op:'film',page:'Packing',subject:'https://example.com/movie.mp4'})).toThrow();
    expect(()=>composeBoard(updated,{op:'rename',page:'Packing',subject:'Overview'})).toThrow();
    expect(recipe.pages).toBeUndefined();
  });
  it('defers compound requests and leaves questions alone; repeated names require a specific figure',()=>{
    expect(dashboardEdit('Move Waste.xlsx to page A and add a film to page B')).toBeUndefined();
    expect(dashboardEdit('Should we move this chart to page A?')).toBeUndefined();
    const recipe=sample();recipe.queries.push({...recipe.queries[0],id:'other'});
    expect(()=>composeBoard(recipe,{op:'move',page:'A',subject:'Waste.xlsx'})).toThrow(/Several results/);
  });
  it('renders the room demonstration from its current readings with an interactive page, process and real film',async()=>{
    const html=await handoverBoard({Downtime:[2,3],'Good output':[90]});
    const partial = await handoverBoard({Downtime:[0,3],'Good output':[90,91,92]});
    expect(partial).toContain('Partial · 1 of 3 excluded');
    expect(partial).toContain('Not recorded');
    expect(html).not.toContain('Partial ·');
    expect(html).toContain('page:Shift handover');
    expect(html).toContain('Agree the next observation');
    expect(html).toContain('/factory-science/e09.mp4');
    expect(html).toContain('>5<');
    expect(html).toMatch(/<details class="metric-drill"[^>]*data-secondary[^>]*data-measure="1"/);
    expect(html).toContain("script-src 'none'");
  });
});
